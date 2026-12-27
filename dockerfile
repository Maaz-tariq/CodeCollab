# BUILD THE FRONTEND 
# Node + Linux OS image
FROM node:24-alpine AS frontend-build 

# Copy all frontend in app
COPY ./Frontend /app

# Make app main workin deirectory
WORKDIR /app

# Install frontend dependencies
RUN npm install

# Build the dist
RUN npm run build

# ------------------------

# BUILD THE BACKEND

# Node + Linux OS image
FROM node:24-alpine

# Copy backend in app
COPY ./Backend /app

# Make app main working directory
WORKDIR /app

# Install backend dependencies
RUN npm install

# From dist file in frontend copy contend to public in backend
COPY --from=frontend-build /app/dist /app/public

# Run the production
CMD ["node", "server.js"]