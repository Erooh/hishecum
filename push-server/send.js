const admin = require('firebase-admin');
const webpush = require('web-push');
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
const db = admin.firestore();
(async () => {
  for (const d of (await db.collection('reminders').get()).docs) {
    const { sub, items = [] } = d.data();
    if (!sub) continue;
    const sent = [];
    for (const i of items.filter(x => !x.done && x.at <= Date.now())) {
      try { await webpush.sendNotification(JSON.parse(sub), JSON.stringify({ body: i.text }), { urgency: 'high' }); sent.push(i.id); }
      catch (e) { console.error('send failed', e.statusCode); }
    }
    if (!sent.length) continue;
    await db.runTransaction(async t => {
      const now = (await t.get(d.ref)).data().items || [];
      t.update(d.ref, { items: now.map(i => {
        if (!sent.includes(i.id)) return i;
        if (!i.daily) return { ...i, done: true };
        let at = i.at; while (at <= Date.now()) at += 864e5;
        return { ...i, at };
      }) });
    });
  }
})().catch(e => { console.error(e.message); process.exit(1); });
