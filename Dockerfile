FROM python:3.12-slim AS asset-build
WORKDIR /build
COPY requirements-3d.txt ./
RUN pip install --no-cache-dir -r requirements-3d.txt
COPY scripts/generate_aaa_assets.py ./scripts/generate_aaa_assets.py
RUN python scripts/generate_aaa_assets.py --public-dir /build/aaa-assets

FROM node:26-bookworm-slim
ENV NODE_ENV=production PORT=8787
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server.js simulation-server.js ./
COPY src ./src
COPY public ./public
COPY --from=asset-build /build/aaa-assets ./public/aaa-assets
RUN mkdir -p /app/data /app/backups && chown -R node:node /app
USER node
EXPOSE 8787 8790
VOLUME ["/app/data", "/app/backups"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.js"]
