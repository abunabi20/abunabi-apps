import { GoogleAuth } from 'google-auth-library'; import fs from 'fs';
const a = new GoogleAuth({ credentials: JSON.parse(process.env.SA), scopes: 'https://www.googleapis.com/auth/cloud-platform' }), c = await a.getClient(), B = 'https://firebaserules.googleapis.com/v1/';
const r = (await c.request({ url: B + 'projects/awla-dhahran/releases/cloud.firestore' })).data, s = (await c.request({ url: B + r.rulesetName })).data;
fs.writeFileSync('live.rules', s.source.files[0].content.replace(/token\.email == '[^']+'/, "token.email == 'admin@test.sa'")); console.log('rules lines', s.source.files[0].content.split('\n').length);
