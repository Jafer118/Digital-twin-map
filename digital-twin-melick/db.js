const { Database } = require('arangojs');

const db = new Database({
    url: 'http://localhost:8080',
    databaseName: '_system'
});

db.useBasicAuth('root', 'mysecretpassword');

async function testConnection() {
    try {
        const version = await db.version();
        console.log(`Connected to ArangoDB! Version: ${version.server}`);
    } catch (err) {
        console.error('Connection failed:', err);
    }
}

testConnection();