import { Hono } from "hono";
import leagues from "./leagues";
import teams from "./teams";

const routes = new Hono();

routes.route("/leagues", leagues);
routes.route("/teams", teams);

export default routes;
