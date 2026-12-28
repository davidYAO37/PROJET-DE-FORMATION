# Démo du guide Easy Medical

## Instance isolée (ne jamais pointer sur la production)

```powershell
# 1. mongod dédié et jetable (port 27117, données hors repo)
& "C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe" --dbpath "$env:TEMP\easymed-demo-mongo" --port 27117 --bind_ip 127.0.0.1

# 2. Serveur Next de démo sur le port 3100 (env de process, prioritaires sur .env)
# NEXT_DIST_DIR isole le build dev dans .next-demo : sans lui, le second
# `next dev` est refusé car l'instance du port 3000 détient le verrou .next.
$env:MONGO_URI="mongodb://127.0.0.1:27117"; $env:SMTP_HOST=""; $env:NEXT_PUBLIC_BASE_URL="http://localhost:3100"; $env:COOKIE_SECURE="false"; $env:NEXT_DIST_DIR=".next-demo"
node ./node_modules/next/dist/bin/next dev -H 127.0.0.1 -p 3100
```

## Seed (idempotent, refuse toute URI non locale)

```powershell
$env:MONGO_URI="mongodb://127.0.0.1:27117"
node scripts/demo-guide/seed-demo.cjs
```

Base principale : `bd_esaymed` (comptes + entreprise) ; base tenant : `bd_demo_guide`.

## Captures + vérification

```powershell
node scripts/demo-guide/capture-guide.mjs
```

Produit `public/guide/<service>/NN-slug.png`, `scripts/demo-guide/rapport-verification.json` et `scripts/demo-guide/verif/*.png`.

## Comptes démo (mot de passe commun : `Demo1234!`)

| Email | Rôle |
|---|---|
| superadmin@demo.local | adminsuper |
| admin@demo.local | admin |
| accueil@demo.local | accueil |
| medecin@demo.local | medecin |
| dentaire@demo.local | medecin (services medecin + dentaire) |
| infirmier@demo.local | infirmier |
| sagefemme@demo.local | sagefemme |
| laboratoire@demo.local | technicienlabo |
| biologiste@demo.local | biologiste |
| radio@demo.local | radiologue |
| pharmacie@demo.local | pharmacien |
| caisse@demo.local | caisse |
| facturation@demo.local | facturation |
| comptabilite@demo.local | comptable |
| gestion@demo.local | personnel/parc/consommables (permissions personnalisées) |
