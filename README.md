# Invitación con árbol de invitados

La web **es** la invitación. Cada persona tiene su propio enlace (o usuario + código) y,
desde ahí, confirma si va y puede añadir a sus propios invitados, que salen como ramas de su nodo.

- **Tú (superadmin)** entras con usuario `admin` y la contraseña `ADMIN_PASSWORD`.
  Ves el árbol completo, estadísticas, lista con filtros, CSV, y puedes añadir, renombrar,
  cambiar estado, mover o borrar ramas, y editar los datos del evento (Ajustes).
- **Cada invitado** ve su invitación, confirma o no, y ve solo **su propia rama**.
  Al añadir a alguien recibe su enlace, su usuario y su código para enviarlos por WhatsApp.
  Si no invita a nadie, su nodo se queda tal cual.

## Probar en tu PC (sin Supabase)

```powershell
cd invitacion
npm install
npm run dev
```

Abre http://localhost:3000 y entra con `admin` / `admin123` (está en `.env.local`, solo para pruebas).
Sin variables de Supabase, los datos se guardan en `.data/db.json`.

## Publicar (Supabase + Vercel)

1. En https://vercel.com → **Add New → Project** → importa el repositorio.
2. En el proyecto: **Storage → Supabase** (integración de Vercel). Vercel recibe solas las variables
   (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `POSTGRES_URL`…); nadie copia claves a mano.
3. En **Settings → Environment Variables** añade `ADMIN_PASSWORD` (una contraseña larga).
4. **Redeploy**. Las tablas se crean solas en la primera visita (`CREATE TABLE IF NOT EXISTS`);
   `supabase/schema.sql` queda como referencia por si prefieres crearlas a mano.
5. Entra en `https://tu-app.vercel.app/entrar` con usuario `admin` y tu contraseña.

La app habla con Supabase por su API HTTP (`SUPABASE_URL` + `SUPABASE_SECRET_KEY`), que no deja
conexiones abiertas en las funciones de Vercel. `POSTGRES_URL` solo se usa para crear las tablas la
primera vez, o como respaldo si faltan las claves de la API.

> Si cambias `ADMIN_PASSWORD`, se cierran todas las sesiones de admin abiertas.

## Cómo funciona

| Ruta | Qué hace |
|---|---|
| `/i/CODIGO` | Enlace personal: abre la invitación de esa persona y la deja con la sesión iniciada |
| `/entrar` | Entrar con usuario + código (o `admin` + contraseña) |
| `/` | La invitación del invitado: confirmar, ver su rama, añadir invitados |
| `/admin` | Panel del superadmin con el árbol completo |

- El usuario se genera a partir del nombre (`María José Pérez` → `mariajoseperez`; si se repite, `…2`).
- El código es de 6 caracteres sin letras confusas (sin 0/O ni 1/I/L).
- En **Ajustes** puedes poner fecha, lugar y mensaje, limitar cuántos invitados puede añadir cada persona
  o cerrar la opción de invitar.
- Un invitado solo puede quitar a alguien que añadió él mismo y que todavía no ha invitado a nadie.
  Borrar ramas completas o moverlas lo haces tú desde el panel.

## Estructura

```
app/actions.ts        acciones del servidor (permisos incluidos)
app/page.tsx          invitación del invitado
app/admin/page.tsx    panel del superadmin
app/i/[code]/route.ts enlace personal
lib/db.ts             Postgres de Supabase (o archivo local si no hay base de datos)
lib/session.ts        sesiones con cookie httpOnly
components/GuestTree  grafo de nodos circulares (React Flow)
lib/graph.ts          layout radial + fuerzas (d3-force) y colores por rama
app/globals.css       estilos con el sistema de diseño Graphite
supabase/schema.sql   tablas
```
