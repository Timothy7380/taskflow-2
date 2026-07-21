# TaskFlow

3 files: `schema.sql` (MySQL), `server.js` (Node/Express API + serves frontend), `public/index.html` (React via CDN, no build step).

## Run

```bash
mysql -u root -p < schema.sql
npm install
cp .env.example .env
npm start
```

Open `http://localhost:4000`.

## API

| Method | Route            | Description       |
|--------|------------------|--------------------|
| GET    | `/api/tasks`     | List all tasks     |
| POST   | `/api/tasks`     | Create a task      |
| PUT    | `/api/tasks/:id` | Update a task      |
| DELETE | `/api/tasks/:id` | Delete a task      |

Avatar and attachment images are uploaded as real files (`multipart/form-data` via multer), stored in `uploads/`, and served statically. Only the file path is stored in MySQL. Deleting or replacing a task's image removes the old file from disk.
