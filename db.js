// db.js
const { PrismaClient } = require('@prisma/client');

function getPrismaClient() {
    return new PrismaClient();
}

module.exports = getPrismaClient;
