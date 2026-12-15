# inacap2030

Sistema de gestión para farmacia con API REST, aplicación web y PostgreSQL.

## Requisitos

- Node.js 20 o superior
- Docker con Docker Compose

## Configuración local

1. Copia `.env.example` a `.env` y establece un `POSTGRES_PASSWORD` seguro.
2. Copia `backend/.env.example` a `backend/.env`. Usa la misma contraseña
   PostgreSQL en `DATABASE_URL` y establece valores únicos para
   `JWT_ACCESS_SECRET`, `ADMIN_PASSWORD` y `DEMO_STAFF_PASSWORD`.
3. Inicia PostgreSQL y prepara la API:

   ```powershell
   docker compose up -d postgres
   cd backend
   npm install
   npm run prisma:generate
   npm run prisma:migrate
   npm run seed
   npm run dev
   ```

4. En otra terminal, inicia el frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

La API queda en `http://localhost:3000` y el frontend en `http://localhost:5173`.
Consulta [backend/README.md](./backend/README.md) para configuración y scripts
adicionales. No publiques los archivos `.env` locales.
