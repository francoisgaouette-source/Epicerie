// Essais du ménage des trouvailles : node trouvailles-texte.test.ts
import assert from "node:assert/strict";
import { cleLien, nettoyer, noteDe, objetUtile, sansSignature, titreDePage } from "./trouvailles-texte.ts";

const I = "https://www.instagram.com/";
assert.equal(cleLien(I + "reel/Dgu3OWaT25q/?bqrl=abc"), cleLien(I + "p/Dgu3OWaT25q/?x=1"));
assert.notEqual(cleLien(I + "reel/Dgu3OWaT25q/"), cleLien(I + "reel/DgvMDNSs6Sw/"));
assert.notEqual(cleLien(I + "reel/abc/"), cleLien(I + "reel/ABC/"));
assert.equal(cleLien("https://youtu.be/XyZ?si=1"), cleLien("https://www.youtube.com/watch?v=XyZ&feature=share"));
assert.notEqual(cleLien("https://youtube.com/watch?v=a"), cleLien("https://youtube.com/watch?v=b"));
assert.notEqual(cleLien("https://ex.com/page?id=1"), cleLien("https://ex.com/page?id=2"));
assert.equal(cleLien("https://ex.com/page/?utm_source=x"), cleLien("https://www.ex.com/page"));
assert.notEqual(cleLien("https://facebook.com/watch?v=1"), cleLien("https://facebook.com/watch?v=2"));
assert.equal(cleLien("https://www.facebook.com/share/r/1FD/?mibextid=w"), "facebook.com/share/r/1FD");

const lien = I + "reel/DgvSkhJs9D0/";
const transfert = `Prénom\nMa devise\n\n---------- Forwarded message ---------\nFrom: Moi <moi@exemple.com>\nDate: Wed, Dec 9, 2026 at 18:39\nSubject: Break X\nTo: Moi <moi@exemple.com>\n\n\n${lien}`;
const htmlSig = `<div dir="ltr"><div><div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature"><div>Prénom</div><div>Ma devise</div><a href="https://monsite.com">x</a></div></div><div class="gmail_quote">${lien}</div></div>`.replace('<a href="https://monsite.com">x</a>', "");
assert.equal(nettoyer(transfert, htmlSig), lien);
assert.equal(nettoyer("À faire dans la partie\n\n" + transfert, htmlSig), `À faire dans la partie\n\n${lien}`);
assert.ok(nettoyer(transfert).startsWith("Prénom")); // sans HTML : dans le doute, on garde
assert.equal(nettoyer(lien + "\n\nSent from my iPad"), lien);
assert.equal(nettoyer(lien + "\n\nEnvoyé de mon iPhone"), lien);
assert.equal(nettoyer("De: trois idées\nÀ: voir"), "De: trois idées\nÀ: voir"); // hors transfert, rien n'est retiré
assert.ok(!sansSignature('<div class="gmail_signature"><div><a href="https://a.com">x</a></div></div><p>reste</p>').includes("a.com"));
assert.equal(noteDe(lien), "");
assert.equal(noteDe("Belle idée " + lien), "Belle idée");

assert.equal(objetUtile("StrokesGain on Instagram"), "");
assert.equal(objetUtile("Fwd: Break X Golf | Stats & Practice Plans on Instagram"), "");
assert.equal(objetUtile("https://www.facebook.com/share/r/1/?x=1 Sent from my iPad"), "");
assert.equal(objetUtile("Re: Fwd: Idée de putt"), "Idée de putt");
assert.equal(objetUtile("Letterboxd • Social film discovery."), "Letterboxd • Social film discovery.");

assert.equal(titreDePage('My Golf Center sur Instagram: "Track stats for free in My Golf Center.\n\n#golftips #golfstats"'), "Track stats for free in My Golf Center.");
assert.equal(titreDePage("43 k vues · 46 réactions | Every stroke measured. Better every day. 📊\n\nPutt on your mat"), "Every stroke measured. Better every day. 📊");
assert.equal(titreDePage('Break X Golf | Stats & Practice Plans sur Instagram: "Most golfers only shoot their handicap 1 round in 5 👇\n\nYour'), "Most golfers only shoot their handicap 1 round in 5 👇");
assert.equal(titreDePage("X sur Instagram"), "");
assert.ok(titreDePage("a ".repeat(200)).length <= 121);
console.log("Tous les essais passent.");
