# syntax=docker/dockerfile:1

FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /src
COPY app/package.json app/package-lock.json app/
COPY server/package.json server/package-lock.json server/
RUN npm ci --prefix app && npm ci --prefix server
COPY app app
COPY server server
RUN npm run build --prefix server && npm run build --prefix app
RUN npm prune --omit=dev --prefix server

FROM node:24-alpine
ENV NODE_ENV=production PORT=3000 APP_DIR=/immo-tracker/app TZ=Europe/Brussels
WORKDIR /immo-tracker/server
COPY --from=build /src/server/package.json ./
COPY --from=build /src/server/node_modules node_modules
COPY --from=build /src/server/dist dist
COPY --from=build /src/app/dist/app/browser /immo-tracker/app
RUN mkdir data && chown node:node data
USER node
VOLUME /immo-tracker/server/data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO /dev/null http://127.0.0.1:3000/api/sources || exit 1
CMD ["node", "dist/main.js"]
