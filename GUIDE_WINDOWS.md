# Lancer InterviewLab sous Windows

## 1. Prérequis

- **Docker Desktop** (avec WSL 2), démarré : https://www.docker.com/products/docker-desktop/
- 8 Go de RAM minimum (16 Go conseillés) et environ 10 Go d'espace disque (images + modèle d'IA).
- Facultatif : **Ollama pour Windows** (utilise la carte graphique, donc l'IA va bien plus vite) : https://ollama.com/download

> Gardez le nom du dossier **`interviewlab`** : Docker nomme le volume de la base d'après ce dossier,
> et vos données PostgreSQL existantes sont ainsi conservées.

## 2. Configuration (une seule fois)

Le fichier `.env` à la racine contient déjà le mot de passe PostgreSQL, `JWT_SECRET` et `OLLAMA_MODEL`.
Si vous partez de `.env.example`, copiez-le en `.env` et remplacez `JWT_SECRET` par une longue chaîne aléatoire.

## 3. Lancement avec Docker (méthode recommandée)

Dans PowerShell, à la racine du projet :

```powershell
docker compose up -d --build
```

Au **premier** lancement, Docker télécharge les images et le modèle d'IA `qwen2.5:3b` (environ 2 Go).
Pour suivre le téléchargement du modèle :

```powershell
docker compose logs -f ollama-pull
```

Quand il affiche `success`, ouvrez **http://localhost:3000**, créez un compte et suivez le parcours :
Mes CV → importer un PDF → Nouvelle simulation → entretien → rapport.

| Adresse | Rôle |
|---|---|
| http://localhost:3000 | Application |
| http://localhost:8080/swagger-ui.html | API (Swagger) : après `POST /api/auth/login`, les autres appels sont authentifiés |
| http://localhost:8000/health | État du Service IA et d'Ollama |

Arrêter : `docker compose down`
**Ne lancez jamais `docker compose down -v`** : l'option `-v` supprime les volumes, donc la base de données et les CV.

## 4. Variante : Ollama installé sous Windows (plus rapide)

Sans carte graphique NVIDIA configurée pour Docker, Ollama tourne sur le processeur dans le conteneur : une génération peut prendre une à plusieurs minutes.
Avec Ollama pour Windows :

```powershell
ollama pull qwen2.5:3b
```

Ajoutez dans `.env` :

```
OLLAMA_BASE_URL=http://host.docker.internal:11434
```

puis lancez tout sauf le conteneur Ollama :

```powershell
docker compose up -d --build postgres ai-service backend frontend
```

## 5. Variante : développement sans Docker pour les applications

La base reste dans Docker : `docker compose up -d postgres`. Ensuite, dans quatre terminaux :

```powershell
# Ollama (si installé sous Windows)
ollama serve

# Service IA (Python 3.12)
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt -r requirements-speech.txt
uvicorn app.main:app --port 8000

# Backend (Java 21) : lit automatiquement ..\.env
cd backend
.\mvnw.cmd spring-boot:run

# Frontend (Node.js 22)
cd frontend
npm install
npm run dev
```

## 6. Problèmes fréquents

| Symptôme | Solution |
|---|---|
| `port is already allocated` (5433, 8080, 3000...) | Un autre programme utilise le port : arrêtez-le, ou changez le port à gauche dans `docker-compose.yml`. |
| CV ou simulation « en échec » avec un message sur Ollama | Vérifiez http://localhost:8000/health. Si `modelAvailable` vaut `false` : `docker compose exec ollama ollama pull qwen2.5:3b`. Puis cliquez sur **Réessayer**. |
| La génération des questions est longue | Normal sur le processeur. Utilisez la variante 4 (Ollama Windows) ou gardez `qwen2.5:3b`. |
| « Le PDF ne contient pas de texte lisible » | Le CV est une image scannée : exportez-le en PDF texte depuis Word, Canva... |
| La réponse vocale échoue | Au premier usage, le Service IA télécharge le modèle Whisper (environ 150 Mo, Internet nécessaire). Vous pouvez toujours répondre par écrit. |
| L'avatar ne lit pas la question | La lecture utilise les voix du navigateur : utilisez Edge ou Chrome, et vérifiez le son. La question reste affichée à l'écran. |
| Repartir d'une base vide | Seulement si vous acceptez de **perdre toutes les données** : `docker compose down -v`, puis `docker compose up -d --build`. |
