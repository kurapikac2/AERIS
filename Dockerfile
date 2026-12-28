FROM node:24-bookworm-slim AS client
WORKDIR /workspace/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS publish
WORKDIR /workspace
COPY src/Aeris.Api/ src/Aeris.Api/
COPY --from=client /workspace/src/Aeris.Api/wwwroot/ src/Aeris.Api/wwwroot/
RUN dotnet publish src/Aeris.Api -c Release --output /publish -p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=publish /publish .
USER $APP_UID
ENTRYPOINT ["dotnet","Aeris.Api.dll"]
