FROM node:24-slim AS build
WORKDIR /app
COPY package*.json .npmrc ./
# --ignore-scripts: o better-sqlite3 já traz o binário pronto e a imagem não tem compilador.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
# Onde fica o SQLite; o usuário sem privilégio precisa escrever aqui.
RUN mkdir data && chown node:node data
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
