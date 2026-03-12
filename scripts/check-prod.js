
const https = require('https');

https.get('https://portal.prezenzaa.com.br', (res) => {
  console.log('statusCode:', res.statusCode);
  console.log('headers:', res.headers);
}).on('error', (e) => {
  console.error(e);
});
