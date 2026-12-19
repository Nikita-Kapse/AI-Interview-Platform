const https = require('https');

https.get('https://generativelanguage.googleapis.com/v1beta/models?key=AIzaSyDxJIxE1l7QPyMO0j5HG1tdOASSKCOq0gI', (res) => {
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  res.on('end', () => {
    const models = JSON.parse(data);
    if (models.models) {
        console.log(models.models.map(m => m.name).join('\n'));
    } else {
        console.log("Error:", data);
    }
  });
}).on("error", (err) => {
  console.log("Error: " + err.message);
});
