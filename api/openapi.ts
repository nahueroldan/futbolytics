import { Hono } from "hono";
import fixtures from "./modules/fixtures/routes";
import leagues from "./modules/leagues/routes";
import players from "./modules/players/routes";
import teams from "./modules/teams/routes";

const routes = new Hono();

const openApiSpec = {
	openapi: "3.0.0",
	info: {
		title: "Futbolytics API",
		version: "0.1.0",
		description: "API for football analytics data",
	},
	servers: [{ url: "/api" }],
	tags: [
		{ name: "Health", description: "Health check endpoints" },
		{ name: "Leagues", description: "League management" },
		{ name: "Teams", description: "Team management" },
		{ name: "Players", description: "Player management" },
		{ name: "Fixtures", description: "Fixture management" },
	],
	paths: {
		"/health": {
			get: {
				tags: ["Health"],
				summary: "Health check",
				responses: {
					"200": {
						description: "OK",
						content: {
							"application/json": {
								schema: {
									type: "object",
									properties: { status: { type: "string" } },
								},
							},
						},
					},
				},
			},
		},
		"/leagues": {
			get: {
				tags: ["Leagues"],
				summary: "List leagues",
				parameters: [
					{ name: "country_code", in: "query", schema: { type: "string" } },
					{ name: "tier", in: "query", schema: { type: "integer" } },
					{
						name: "page",
						in: "query",
						schema: { type: "integer", default: 1 },
					},
					{
						name: "per_page",
						in: "query",
						schema: { type: "integer", default: 20 },
					},
					{ name: "locale", in: "query", schema: { type: "string" } },
				],
				responses: {
					"200": { description: "Paginated list of leagues" },
				},
			},
		},
		"/leagues/{slug}": {
			get: {
				tags: ["Leagues"],
				summary: "Get league by slug",
				parameters: [
					{
						name: "slug",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
				],
				responses: {
					"200": { description: "League details" },
					"404": { description: "League not found" },
				},
			},
		},
		"/leagues/{slug}/seasons": {
			get: {
				tags: ["Leagues"],
				summary: "Get seasons for a league",
				parameters: [
					{
						name: "slug",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
				],
				responses: {
					"200": { description: "List of seasons" },
					"404": { description: "League not found" },
				},
			},
		},
		"/leagues/{slug}/standings": {
			get: {
				tags: ["Leagues"],
				summary: "Get standings for a league",
				parameters: [
					{
						name: "slug",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
					{
						name: "season",
						in: "query",
						schema: { type: "string", format: "uuid" },
						description:
							"Season ID. If omitted, uses the current season for the league.",
					},
				],
				responses: {
					"200": { description: "League standings with team info" },
					"400": { description: "Missing league slug" },
					"404": { description: "League not found" },
				},
			},
		},
		"/teams": {
			get: {
				tags: ["Teams"],
				summary: "List teams",
				parameters: [
					{ name: "country_code", in: "query", schema: { type: "string" } },
					{
						name: "page",
						in: "query",
						schema: { type: "integer", default: 1 },
					},
					{
						name: "per_page",
						in: "query",
						schema: { type: "integer", default: 20 },
					},
					{ name: "locale", in: "query", schema: { type: "string" } },
				],
				responses: {
					"200": { description: "Paginated list of teams" },
				},
			},
		},
		"/teams/{slug}": {
			get: {
				tags: ["Teams"],
				summary: "Get team by slug",
				parameters: [
					{
						name: "slug",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
				],
				responses: {
					"200": { description: "Team details" },
					"404": { description: "Team not found" },
				},
			},
		},
		"/teams/{slug}/leagues": {
			get: {
				tags: ["Teams"],
				summary: "Get leagues for a team",
				parameters: [
					{
						name: "slug",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
				],
				responses: {
					"200": { description: "List of leagues" },
					"404": { description: "Team not found" },
				},
			},
		},
		"/teams/{slug}/squad": {
			get: {
				tags: ["Teams"],
				summary: "Get current squad for a team",
				parameters: [
					{
						name: "slug",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
				],
				responses: {
					"200": { description: "Team squad with player details" },
					"404": { description: "Team not found" },
				},
			},
		},
		"/players/{slug}": {
			get: {
				tags: ["Players"],
				summary: "Get player details by slug",
				parameters: [
					{
						name: "slug",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
				],
				responses: {
					"200": { description: "Player details with team info" },
					"404": { description: "Player not found" },
				},
			},
		},
		"/fixtures": {
			get: {
				tags: ["Fixtures"],
				summary: "List fixtures",
				parameters: [
					{ name: "status", in: "query", schema: { type: "string" } },
					{ name: "round", in: "query", schema: { type: "string" } },
					{
						name: "date",
						in: "query",
						schema: { type: "string", format: "date" },
					},
					{ name: "team", in: "query", schema: { type: "string" } },
					{ name: "season", in: "query", schema: { type: "string" } },
					{
						name: "page",
						in: "query",
						schema: { type: "integer", default: 1 },
					},
					{
						name: "per_page",
						in: "query",
						schema: { type: "integer", default: 20 },
					},
				],
				responses: {
					"200": { description: "Paginated list of fixtures with team info" },
				},
			},
		},
		"/fixtures/{id}": {
			get: {
				tags: ["Fixtures"],
				summary: "Get fixture detail with events and lineups",
				parameters: [
					{
						name: "id",
						in: "path",
						required: true,
						schema: { type: "string" },
					},
				],
				responses: {
					"200": { description: "Fixture detail with events and lineups" },
					"404": { description: "Fixture not found" },
				},
			},
		},
	},
};

const swaggerHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Futbolytics API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({
        url: '/api/doc.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIBundle.presets.standalone],
      });
    };
  </script>
</body>
</html>`;

routes.get("/doc.json", (c) => c.json(openApiSpec));
routes.get("/docs", (c) => c.html(swaggerHtml));

routes.route("/leagues", leagues);
routes.route("/teams", teams);
routes.route("/fixtures", fixtures);
routes.route("/", players);

export default routes;
