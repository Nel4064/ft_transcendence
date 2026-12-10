FROM docker.io/library/node:24-alpine3.23 AS dev

# Execute the following commands in Docker image environment

WORKDIR /app
COPY package*.json ./
RUN npm install

COPY prisma ./prisma/
RUN npx prisma generate

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

COPY . .

EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
CMD [ "npm", "run", "start:dev" ]


#production
FROM docker.io/library/node:24-alpine3.23 AS prod
WORKDIR /app
COPY package*.json ./
#devDependencies kept on purpose: the prisma CLI runs 'db push' at startup
RUN npm ci
COPY . .
#generate the Prisma client, then compile TypeScript into dist/
RUN npx prisma generate && npm run build
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main"]
