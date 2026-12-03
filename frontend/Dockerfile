FROM docker.io/library/node:24-alpine3.23 AS dev

WORKDIR /app
COPY package*.json ./
RUN npm install

COPY . .

# default port for Vite development server
EXPOSE 5173

# CMD: run after docker is built and container is started
# npx vite --host: run vite dev server && listen on all network interfaces (not only localhost)
CMD ["npx", "vite", "--host" ]


# ---------- production ----------
# 1) build: compile the site into static files (dist/)
FROM docker.io/library/node:24-alpine3.23 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2) prod: a small nginx image serving only the built files, no Node.js
FROM docker.io/library/nginx:1.30-alpine3.24 AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
