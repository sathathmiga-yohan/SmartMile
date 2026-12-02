import { defineRailway, project, service } from "railway/iac";

export const partial = "backend";

export default defineRailway((context) =>
  project(context.projectName, {
    resources: [
      service("backend", {
        preDeploy: "python -m alembic upgrade head",
        start: 'python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"',
        healthcheck: "/api/v1/health",
      }),
    ],
  }),
);
