const express = require('express');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Menambahkan baris ini

// Dummy for now
app.get('/', (req, res) => {
    res.sendFile(__dirname + '/public/index.html');
});

const authenticate = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Unauthorized' });
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ message: 'Invalid token' });
    }
};

app.post('/login', (req, res) => {
    const { password } = req.body;
    if (password === process.env.ADMIN_PASSWORD) {
        const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET);
        return res.json({ token });
    }
    res.status(401).json({ message: 'Wrong password' });
});

app.get('/teams', async (req, res) => {
    const teams = await prisma.team.findMany({ include: { group: true } });
    res.json(teams.map(t => ({ id: t.id, name: t.name, code: t.code, group: t.group.name })));
});

app.post('/teams', authenticate, async (req, res) => {
    const { name, code, groupName } = req.body;
    if (!name || !code || !groupName) return res.status(400).json({ message: 'Missing fields' });
    
    let group = await prisma.group.findUnique({ where: { name: groupName } });
    if (!group) group = await prisma.group.create({ data: { name: groupName } });
    
    try {
        const team = await prisma.team.create({
            data: { name, code, groupId: group.id }
        });
        res.status(201).json(team);
    } catch (e) {
        res.status(400).json({ message: 'Team code already exists' });
    }
});

app.get('/groups', async (req, res) => {
    const groups = await prisma.group.findMany({ include: { teams: true } });
    res.json(groups.map(g => ({ group: g.name, teams: g.teams.map(t => ({ id: t.id, name: t.name, code: t.code })) })));
});

app.get('/matches', async (req, res) => {
    const { phase, status } = req.query;
    const matches = await prisma.match.findMany({
        where: { ...(phase && { phase }), ...(status && { status }) },
        include: { teamA: true, teamB: true }
    });
    res.json(matches.map(m => ({ 
        id: m.id, 
        teamA: m.teamA ? m.teamA.name : 'TBD', 
        teamB: m.teamB ? m.teamB.name : 'TBD', 
        scoreA: m.scoreA, 
        scoreB: m.scoreB, 
        phase: m.phase, 
        status: m.status 
    })));
});

app.put('/matches/:id/result', authenticate, async (req, res) => {
    const { scoreA, scoreB } = req.body;
    if (scoreA === undefined || scoreB === undefined || scoreA < 0 || scoreB < 0) return res.status(400).json({ message: 'Invalid score' });
    
    try {
        const match = await prisma.match.findUnique({ where: { id: parseInt(req.params.id) } });
        if (!match) return res.status(404).json({ message: 'Match not found' });

        const updatedMatch = await prisma.match.update({
            where: { id: match.id },
            data: { scoreA, scoreB, status: 'finished' }
        });
        
        if (match.phase === 'knockout' && match.nextMatchId) {
            const winnerId = scoreA > scoreB ? match.teamAId : (scoreB > scoreA ? match.teamBId : null);
            if (winnerId) {
                const incoming = await prisma.match.findMany({
                    where: { nextMatchId: match.nextMatchId },
                    orderBy: { id: 'asc' }
                });
                const isTeamA = incoming[0].id === match.id;
                await prisma.match.update({
                    where: { id: match.nextMatchId },
                    data: isTeamA ? { teamAId: winnerId } : { teamBId: winnerId }
                });
            }
        }

        res.json(updatedMatch);
    } catch (e) {
        res.status(404).json({ message: 'Error updating match' });
    }
});

app.get('/groups/:id/standings', async (req, res) => {
    const groupName = req.params.id;
    const group = await prisma.group.findUnique({
        where: { name: groupName },
        include: { teams: { include: { matchesA: { where: { status: 'finished' } }, matchesB: { where: { status: 'finished' } } } } }
    });

    if (!group) return res.status(404).json({ message: 'Group not found' });

    const standings = group.teams.map(team => {
        let played = 0, won = 0, drawn = 0, lost = 0, goalsFor = 0, goalsAgainst = 0, points = 0;

        team.matchesA.forEach(m => {
            played++;
            goalsFor += m.scoreA;
            goalsAgainst += m.scoreB;
            if (m.scoreA > m.scoreB) { won++; points += 3; }
            else if (m.scoreA === m.scoreB) { drawn++; points += 1; }
            else lost++;
        });

        team.matchesB.forEach(m => {
            played++;
            goalsFor += m.scoreB;
            goalsAgainst += m.scoreA;
            if (m.scoreB > m.scoreA) { won++; points += 3; }
            else if (m.scoreB === m.scoreA) { drawn++; points += 1; }
            else lost++;
        });

        return {
            team: team.name,
            played, won, drawn, lost,
            goalsFor, goalsAgainst,
            goalDiff: goalsFor - goalsAgainst,
            points
        };
    });

    standings.sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff);
    res.json({ group: groupName, standings: standings.map((s, i) => ({ rank: i + 1, ...s })) });
});

app.get('/standings', async (req, res) => {
    const groups = await prisma.group.findMany({
        include: { teams: { include: { matchesA: { where: { status: 'finished' } }, matchesB: { where: { status: 'finished' } } } } }
    });

    const allStandings = groups.map(group => {
        const standings = group.teams.map(team => {
            let played = 0, won = 0, drawn = 0, lost = 0, goalsFor = 0, goalsAgainst = 0, points = 0;

            team.matchesA.forEach(m => {
                played++;
                goalsFor += m.scoreA;
                goalsAgainst += m.scoreB;
                if (m.scoreA > m.scoreB) { won++; points += 3; }
                else if (m.scoreA === m.scoreB) { drawn++; points += 1; }
                else lost++;
            });

            team.matchesB.forEach(m => {
                played++;
                goalsFor += m.scoreB;
                goalsAgainst += m.scoreA;
                if (m.scoreB > m.scoreA) { won++; points += 3; }
                else if (m.scoreB === m.scoreA) { drawn++; points += 1; }
                else lost++;
            });

            return {
                team: team.name,
                played, won, drawn, lost,
                goalsFor, goalsAgainst,
                goalDiff: goalsFor - goalsAgainst,
                points
            };
        });

        standings.sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff);
        return {
            group: group.name,
            standings: standings.map((s, i) => ({ rank: i + 1, ...s }))
        };
    });

    res.json(allStandings);
});

app.post('/tournament/setup', authenticate, async (req, res) => {
    const groups = await prisma.group.findMany({ include: { teams: true } });
    let matchesCreated = 0;

    for (const group of groups) {
        const teams = group.teams;
        for (let i = 0; i < teams.length; i++) {
            for (let j = i + 1; j < teams.length; j++) {
                const existingMatch = await prisma.match.findFirst({
                    where: {
                        teamAId: teams[i].id,
                        teamBId: teams[j].id,
                        phase: 'group'
                    }
                });
                
                if (!existingMatch) {
                    await prisma.match.create({
                        data: {
                            teamAId: teams[i].id,
                            teamBId: teams[j].id,
                            phase: 'group',
                            status: 'scheduled'
                        }
                    });
                    matchesCreated++;
                }
            }
        }
    }
    res.json({ message: "Jadwal fase grup berhasil dibuat", matchesCreated });
});

app.post('/tournament/advance', authenticate, async (req, res) => {
    const unfinishedMatches = await prisma.match.findFirst({
        where: { phase: 'group', status: 'scheduled' }
    });

    if (unfinishedMatches) {
        return res.status(400).json({ message: 'Masih ada pertandingan fase grup yang belum selesai' });
    }

    const groups = await prisma.group.findMany({
        include: { teams: { include: { matchesA: { where: { status: 'finished' } }, matchesB: { where: { status: 'finished' } } } } }
    });

    const topTeams = [];
    for (const group of groups) {
        const standings = group.teams.map(team => {
            let points = 0, goalDiff = 0;
            team.matchesA.forEach(m => {
                if (m.scoreA > m.scoreB) points += 3;
                else if (m.scoreA === m.scoreB) points += 1;
                goalDiff += (m.scoreA - m.scoreB);
            });
            team.matchesB.forEach(m => {
                if (m.scoreB > m.scoreA) points += 3;
                else if (m.scoreB === m.scoreA) points += 1;
                goalDiff += (m.scoreB - m.scoreA);
            });
            return { teamId: team.id, points, goalDiff };
        });

        standings.sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff);
        topTeams.push(standings[0].teamId, standings[1].teamId);
    }

    await prisma.match.deleteMany({ where: { phase: 'knockout' } });

    const r32Matches = [];
    let teamIndex = 0;
    for (let i = 0; i < 16; i++) {
        let teamA = null, teamB = null;
        if (i % 2 === 0) {
            teamA = topTeams[teamIndex++];
        } else {
            teamA = topTeams[teamIndex++];
            teamB = topTeams[teamIndex++];
        }
        const match = await prisma.match.create({
            data: { teamAId: teamA, teamBId: teamB, phase: 'knockout', status: 'scheduled', round: 'Round of 32' }
        });
        r32Matches.push(match);
    }

    const r16Matches = [];
    for(let i=0; i<8; i++) {
        const match = await prisma.match.create({ data: { phase: 'knockout', status: 'scheduled', round: 'Round of 16' } });
        r16Matches.push(match);
    }
    for(let i=0; i<16; i++) {
        await prisma.match.update({ where: { id: r32Matches[i].id }, data: { nextMatchId: r16Matches[Math.floor(i/2)].id } });
        if (r32Matches[i].teamBId === null) {
            const nextMatch = r16Matches[Math.floor(i/2)];
            const isTeamA = i % 2 === 0;
            await prisma.match.update({
                where: { id: nextMatch.id },
                data: isTeamA ? { teamAId: r32Matches[i].teamAId } : { teamBId: r32Matches[i].teamAId }
            });
            await prisma.match.update({
                where: { id: r32Matches[i].id },
                data: { scoreA: 0, scoreB: 0, status: 'finished' }
            });
        }
    }

    const qfMatches = [];
    for(let i=0; i<4; i++) {
        const match = await prisma.match.create({ data: { phase: 'knockout', status: 'scheduled', round: 'Quarterfinals' } });
        qfMatches.push(match);
    }
    for(let i=0; i<8; i++) {
        await prisma.match.update({ where: { id: r16Matches[i].id }, data: { nextMatchId: qfMatches[Math.floor(i/2)].id } });
    }

    const sfMatches = [];
    for(let i=0; i<2; i++) {
        const match = await prisma.match.create({ data: { phase: 'knockout', status: 'scheduled', round: 'Semifinals' } });
        sfMatches.push(match);
    }
    for(let i=0; i<4; i++) {
        await prisma.match.update({ where: { id: qfMatches[i].id }, data: { nextMatchId: sfMatches[Math.floor(i/2)].id } });
    }

    const finalMatch = await prisma.match.create({ data: { phase: 'knockout', status: 'scheduled', round: 'Final' } });
    for(let i=0; i<2; i++) {
        await prisma.match.update({ where: { id: sfMatches[i].id }, data: { nextMatchId: finalMatch.id } });
    }

    res.json({ message: "Jadwal fase knockout berhasil dibuat (Full Tree)" });
});

app.get('/bracket', async (req, res) => {
    const knockoutMatches = await prisma.match.findMany({
        where: { phase: 'knockout' },
        include: { teamA: true, teamB: true },
        orderBy: { id: 'asc' }
    });

    const bracket = knockoutMatches.map(m => ({
        id: m.id,
        teamA: m.teamA ? m.teamA.name : 'TBD',
        teamB: m.teamB ? m.teamB.name : 'TBD',
        scoreA: m.scoreA,
        scoreB: m.scoreB,
        status: m.status,
        round: m.round,
        nextMatchId: m.nextMatchId
    }));

    res.json(bracket);
});

app.delete('/tournament/reset', authenticate, async (req, res) => {
    await prisma.match.updateMany({
        data: { scoreA: null, scoreB: null, status: 'scheduled' }
    });
    res.json({ message: "Turnamen telah di-reset" });
});

app.get('/teams/:id/stats', async (req, res) => {
    const teamId = parseInt(req.params.id);
    const team = await prisma.team.findUnique({
        where: { id: teamId },
        include: { matchesA: { where: { status: 'finished' } }, matchesB: { where: { status: 'finished' } } }
    });

    if (!team) return res.status(404).json({ message: 'Team not found' });

    let played = 0, won = 0, drawn = 0, lost = 0, goalsFor = 0, goalsAgainst = 0;

    team.matchesA.forEach(m => {
        played++;
        goalsFor += m.scoreA;
        goalsAgainst += m.scoreB;
        if (m.scoreA > m.scoreB) won++;
        else if (m.scoreA === m.scoreB) drawn++;
        else lost++;
    });

    team.matchesB.forEach(m => {
        played++;
        goalsFor += m.scoreB;
        goalsAgainst += m.scoreA;
        if (m.scoreB > m.scoreA) won++;
        else if (m.scoreB === m.scoreA) drawn++;
        else lost++;
    });

    res.json({ team: team.name, played, won, drawn, lost, goalsFor, goalsAgainst });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
