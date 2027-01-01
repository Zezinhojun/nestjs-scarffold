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
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
