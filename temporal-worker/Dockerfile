FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY activities.cjs workflows.cjs worker.cjs ./
USER node
CMD ["node", "worker.cjs"]
