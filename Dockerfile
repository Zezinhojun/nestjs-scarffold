FROM node:24-slim AS build
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json .npmrc ./
# `prepare` chama o husky, que não existe sem as dependências de desenvolvimento.
RUN npm pkg delete scripts.prepare && npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Onde fica o SQLite; o usuário sem privilégio precisa escrever aqui.
RUN mkdir data && chown node:node data
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
