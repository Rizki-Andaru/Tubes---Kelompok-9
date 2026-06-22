const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const data = {
    "Grup A": ["Meksiko", "Afrika Selatan", "Korea Selatan", "Ceko"],
    "Grup B": ["Kanada", "Swiss", "Qatar", "Bosnia dan Herzegovina"],
    "Grup C": ["Brasil", "Maroko", "Skotlandia", "Haiti"],
    "Grup D": ["Amerika Serikat", "Australia", "Paraguay", "Turki"],
    "Grup E": ["Jerman", "Curaçao", "Pantai Gading", "Ekuador"],
    "Grup F": ["Belanda", "Jepang", "Swedia", "Tunisia"],
    "Grup G": ["Belgia", "Mesir", "Iran", "Selandia Baru"],
    "Grup H": ["Spanyol", "Uruguay", "Tanjung Verde", "Arab Saudi"],
    "Grup I": ["Prancis", "Senegal", "Irak", "Norwegia"],
    "Grup J": ["Argentina", "Aljazair", "Austria", "Yordania"],
    "Grup K": ["Portugal", "RD Kongo", "Uzbekistan", "Kolombia"],
    "Grup L": ["Inggris", "Ghana", "Panama", "Kroasia"]
};

async function main() {
    for (const [groupName, teams] of Object.entries(data)) {
        const group = await prisma.group.create({ data: { name: groupName } });
        for (let i = 0; i < teams.length; i++) {
            await prisma.team.create({
                data: {
                    name: teams[i],
                    code: `${teams[i].substring(0, 2).toUpperCase()}${i}${groupName.replace(' ', '')}`,
                    groupId: group.id
                }
            });
        }
    }
    console.log("Data berhasil dimasukkan.");
}

main().catch(e => console.error(e)).finally(async () => await prisma.$disconnect());
