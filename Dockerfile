FROM node:24-slim AS build
WORKDIR /app
COPY package*.json .npmrc ./
# --ignore-scripts: o script `prepare` (husky) precisa do git, que a imagem não tem.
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
