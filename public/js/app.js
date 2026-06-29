const app = document.getElementById('app');
let token = localStorage.getItem('token');

function showPage(page) {
    app.innerHTML = `<h2>Memuat...</h2>`;
    
    switch(page) {
        case 'standings':
            loadStandings();
            break;
        case 'matches':
            loadMatches();
            break;
        case 'bracket':
            loadBracket();
            break;
        case 'admin':
            loadAdmin();
            break;
    }
}

async function loadStandings() {
    const res = await fetch('/standings');
    const data = await res.json();
    
    let html = `<h2>Klasemen</h2>`;
    data.forEach(group => {
        html += `<h3>Grup ${group.group}</h3>
        <table>
            <tr>
                <th>Rank</th><th>Tim</th><th>M</th><th>M</th><th>S</th><th>K</th><th>GF</th><th>GA</th><th>GD</th><th>Poin</th>
            </tr>
            ${group.standings.map(t => `
                <tr>
                    <td>${t.rank}</td><td>${t.team}</td><td>${t.played}</td><td>${t.won}</td><td>${t.drawn}</td><td>${t.lost}</td><td>${t.goalsFor}</td><td>${t.goalsAgainst}</td><td>${t.goalDiff}</td><td>${t.points}</td>
                </tr>
            `).join('')}
        </table>`;
    });
    app.innerHTML = html;
}

async function loadMatches() {
    const res = await fetch('/matches');
    const matches = await res.json();
    
    let html = `<h2>Jadwal & Hasil Pertandingan</h2>`;
    html += `<table>
        <tr><th>Tim A</th><th>Tim B</th><th>Hasil</th><th>Status</th></tr>
        ${matches.map(m => `
            <tr>
                <td>${m.teamA}</td><td>${m.teamB}</td>
                <td>${m.status === 'finished' ? `${m.scoreA} - ${m.scoreB}` : 'vs'}</td>
                <td>${m.status}</td>
            </tr>
        `).join('')}
    </table>`;
    app.innerHTML = html;
}

async function loadBracket() {
    const res = await fetch('/bracket');
    const bracket = await res.json();
    
    let html = `<h2>Bracket Knockout</h2>`;
    if (bracket.length === 0) {
        html += `<p>Fase knockout belum dimulai.</p>`;
        app.innerHTML = html;
        return;
    }
    
    const r32 = bracket.filter(m => m.round === 'Round of 32');
    const r16 = bracket.filter(m => m.round === 'Round of 16');
    const qf = bracket.filter(m => m.round === 'Quarterfinals');
    const sf = bracket.filter(m => m.round === 'Semifinals');
    const final = bracket.filter(m => m.round === 'Final');

    const leftR32 = r32.slice(0, 8);
    const rightR32 = r32.slice(8, 16);
    const leftR16 = r16.slice(0, 4);
    const rightR16 = r16.slice(4, 8);
    const leftQF = qf.slice(0, 2);
    const rightQF = qf.slice(2, 4);
    const leftSF = sf.slice(0, 1);
    const rightSF = sf.slice(1, 2);

    const renderMatch = (m) => `
        <div class="match">
            <div class="team ${m.scoreA !== null && m.scoreA > m.scoreB ? 'winner' : ''}">
                <span class="name" title="${m.teamA}">${m.teamA}</span>
                <span class="score">${m.status === 'finished' ? m.scoreA : ''}</span>
            </div>
            <div class="team ${m.scoreB !== null && m.scoreB > m.scoreA ? 'winner' : ''}">
                <span class="name" title="${m.teamB}">${m.teamB}</span>
                <span class="score">${m.status === 'finished' ? m.scoreB : ''}</span>
            </div>
        </div>
    `;

    const renderRound = (title, matches) => `
        <div class="round">
            <h3>${title}</h3>
            ${matches.map(renderMatch).join('')}
        </div>
    `;

    html += `
        <div class="bracket-container-wrapper">
            <div class="bracket-container">
                <div class="bracket-half left">
                    ${renderRound('Round of 32', leftR32)}
                    ${renderRound('Round of 16', leftR16)}
                    ${renderRound('Quarterfinals', leftQF)}
                    ${renderRound('Semifinals', leftSF)}
                </div>
                <div class="bracket-center">
                    <img src="../bracket-world-cup-for-tubes.png" style="display:none;" />
                    ${renderRound('FINAL', final)}
                </div>
                <div class="bracket-half right">
                    ${renderRound('Semifinals', rightSF)}
                    ${renderRound('Quarterfinals', rightQF)}
                    ${renderRound('Round of 16', rightR16)}
                    ${renderRound('Round of 32', rightR32)}
                </div>
            </div>
        </div>
    `;
    app.innerHTML = html;
}

async function loadAdmin() {
    if (!token) {
        app.innerHTML = `
            <h2>Login Admin</h2>
            <input type="password" id="password" placeholder="Password">
            <button onclick="login()">Login</button>
        `;
    } else {
        app.innerHTML = `
            <h2>Panel Admin</h2>
            <button onclick="logout()">Logout</button>
            <hr>
            <h3>Input Hasil Pertandingan</h3>
            <div id="admin-matches"></div>
            <h3>Kontrol Turnamen</h3>
            <button onclick="setupTournament()">Setup Fase Grup</button>
            <button onclick="advanceTournament()">Advance ke Knockout</button>
        `;
        loadAdminMatches();
    }
}

async function login() {
    const password = document.getElementById('password').value;
    const res = await fetch('/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
    });
    if (res.ok) {
        const { token: t } = await res.json();
        token = t;
        localStorage.setItem('token', token);
        showPage('admin');
    } else {
        alert('Login gagal');
    }
}

function logout() {
    token = null;
    localStorage.removeItem('token');
    showPage('admin');
}

async function loadAdminMatches() {
    const res = await fetch('/matches?status=scheduled');
    const matches = await res.json();
    const container = document.getElementById('admin-matches');
    container.innerHTML = matches.map(m => `
        <div>
            ${m.teamA} vs ${m.teamB} 
            <input type="number" id="scoreA-${m.id}" placeholder="Skor A">
            <input type="number" id="scoreB-${m.id}" placeholder="Skor B">
            <button onclick="updateMatch(${m.id})">Simpan</button>
        </div>
    `).join('');
}

async function updateMatch(id) {
    const scoreA = parseInt(document.getElementById(`scoreA-${id}`).value);
    const scoreB = parseInt(document.getElementById(`scoreB-${id}`).value);
    await fetch(`/matches/${id}/result`, {
        method: 'PUT',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ scoreA, scoreB })
    });
    alert('Hasil diperbarui');
    loadAdminMatches();
}

async function setupTournament() {
    await fetch('/tournament/setup', { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } });
    alert('Setup selesai');
    loadAdminMatches();
}

async function advanceTournament() {
    await fetch('/tournament/advance', { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } });
    alert('Advance selesai');
    loadAdminMatches();
}

showPage('standings');
