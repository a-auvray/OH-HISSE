---
tags:
  - cdc
statut: brouillon
---

# 🔐 Transversal

← [[00 - Sommaire|Sommaire]] · [[02 - Périmètre|Périmètre]]

## Authentification
**Écran :** écran de connexion (soigné, dans l'esprit du reste)

**Actions possibles :**
- Se connecter à mon compte
- Entrer en **mode démo**, sans compte
- Se déconnecter

**Fonctionnement :**
- **Compte personnel :** mes vraies données, privées
- **Compte démo :** données fictives pré-remplies, pour les visiteurs et les recruteurs. **Bac à sable par visiteur** : chacun reçoit sa propre copie, modifiable librement, effacée au bout de 24 h. Les visiteurs ne se gênent pas entre eux.
- Base pensée **multi-utilisateurs dès le départ** (chaque donnée rattachée à un utilisateur) : ouvrir l'inscription plus tard ne demandera pas de refonte

> [!warning] ⚠️ Sécurité
> **Acquis du site tableaux :** mots de passe hashés (bcrypt), jetons JWT (stockés dans un cookie httpOnly, hors de portée du JavaScript), clé secrète dans `.env`, même message d'erreur pour un email inconnu et un mauvais mot de passe, rate limiting sur la connexion, CORS restreint en production.
>
> **Nouveau ici — l'autorisation :** être connecté ne suffit plus. Chaque requête ne doit renvoyer que les données **de l'utilisateur connecté** : le compte démo ne doit jamais pouvoir lire ou modifier mes vraies données (sommeil, séances… ce sont des données personnelles).

## Dashboard d'accueil
**Écran :** page d'accueil après connexion, avec une animation d'entrée

**Actions possibles :**
- Accéder aux quatre espaces d'un clic
- Consulter le briefing du jour

**Données affichées :**
- Séance du jour → [[03 - Streetlifting#Génération automatique de séance|Streetlifting]]
- État de récupération → [[05 - Vie courante#Gestionnaire de récupération|Vie courante]]
- Conditions en mer et niveau de danger → [[04 - Marine#Niveau de danger|Marine]]
- Progression de l'objectif principal → [[06 - Objectifs|Objectifs]]
- Briefing du jour → [[05 - Vie courante#Briefings|Vie courante]]

## Navigation
Les quatre espaces s'ouvrent **par un clic** depuis l'accueil, selon une disposition fixe : Vie courante en haut, Objectifs en bas, Streetlifting à gauche, Marine à droite. Détail dans [[11 - Design et navigation|Design et navigation]].

## Badges et easter egg
**Badges :** construits le 08/12/2026 (demandés avec la mise en ligne). Une vitrine des succès obtenus, un catalogue dans `regles/succes.toml`. Rien n'y récompense le danger.

**Easter egg « Essuyer une tempête ! »** (V1, secret) :
- **Déclencheur :** une sortie en mer validée dans le journal, dont les conditions enregistrées correspondent à une tempête : vent moyen de force 10 Beaufort ou plus, soit ≥ 89 km/h (validé le 18/11/2026)
- **Affichage :** rien n'est annoncé à l'avance. Le badge n'apparaît qu'au retour de la nage, une fois la sortie validée, avec une courte animation d'apparition
- **Intention :** un clin d'œil d'humour, pas une invitation. Il ne doit jamais être présenté comme un objectif ni apparaître dans une aide, une liste ou un tutoriel

> [!warning] ⚠️ Pas de récompense pour le danger
> Si le moteur de danger avait déconseillé la sortie, le badge ne doit pas s'afficher comme une réussite. **Décidé :** à ce vent, le niveau est toujours noir ; le badge apparaît sur un ton de clin d'œil inquiet (« Tu es rentré. On n'en parle plus. »), jamais comme un exploit.

