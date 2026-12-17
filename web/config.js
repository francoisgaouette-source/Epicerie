// Réglages publics du Commis (app.lecommis.ai). La clé publique peut être dans le code :
// la sécurité vient des règles de la base.
// Le bêta (beta.lecommis.ai, testeurs seulement) a sa propre base d'essai, « Le Commis bêta » : foyers, produits et listes fictifs,
// rien ne touche aux vrais foyers (décision de Francois, 9 décembre 2026).
(function () {
  const BETA = location.hostname === "beta.lecommis.ai";
  window.EPICERIE_CONFIG = {
    supabaseUrl: BETA ? "https://ziexohcbdaisjosfqxwi.supabase.co" : "https://gandliltstmtfsmsjaew.supabase.co",
    supabaseAnonKey: BETA ? "sb_publishable_3P_Xzfs6AQnDDHRwtr7YaQ_Lf1BA4jB" : "sb_publishable_8b0VbS6YyEf5vrsn5u9m4Q_JJZ1vkmP",
    siteUrl: "https://lecommis.ai/", // site de vente : page Acheter et conditions
    beta: BETA,
    // Compte HoldingAI (compte.letabli.ai) : client OAuth du Commis dans le projet Supabase « HoldingAI Compte »
    HOLDINGAI: {
      clientId: "e4da9233-70d1-48cb-927b-25203475c312",
      app: "le-commis",
      // Le bêta revient sur sa propre adresse après la connexion
      retour: BETA ? "https://beta.lecommis.ai/" : "https://app.lecommis.ai/"
    }
  };
  // L'enveloppe bêta commune lit window.APP_CONFIG (même réglages)
  window.APP_CONFIG = window.EPICERIE_CONFIG;
})();
