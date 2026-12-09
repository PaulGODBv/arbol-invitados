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

### 1. Supabase
1. Crea un proyecto en https://supabase.com.
2. **SQL Editor → New query** → pega el contenido de `supabase/schema.sql` → **Run**.
3. En **Project Settings → API** copia:
   - **Project URL** → `SUPABASE_URL`
   - La clave **secret** (`sb_secret_…`, o la antigua `service_role`) → `SUPABASE_SECRET_KEY`

   La clave secreta solo se usa en el servidor. Las tablas tienen RLS activado sin políticas,
   así que nadie puede leerlas desde fuera con la clave pública.

### 2. Vercel
1. Sube la carpeta `invitacion` a un repositorio de GitHub (el `.gitignore` ya excluye `.env.local` y `.data`).
2. En https://vercel.com → **Add New → Project** → importa el repositorio.
3. En **Environment Variables** añade:
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
   - `ADMIN_PASSWORD` → una contraseña larga, distinta de `admin123`
4. **Deploy**. Entra en `https://tu-app.vercel.app/entrar` con `admin` y tu contraseña.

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
lib/db.ts             Supabase (o archivo local si no hay Supabase)
lib/session.ts        sesiones con cookie httpOnly
components/GuestTree  grafo de nodos circulares (React Flow)
lib/graph.ts          layout radial + fuerzas (d3-force) y colores por rama
app/globals.css       estilos con el sistema de diseño Graphite
supabase/schema.sql   tablas
```
