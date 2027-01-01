using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
 services = [(name = "preview", worker = (
   compatibilityDate = "2026-12-08",
   modules = [(name = "main.js", esModule = "import route from './route.js';export default {fetch(){return Response.json(route)}}"),
              (name = "route.js", esModule = embed "dist/default.js")]
 ))],
 sockets = [(name = "local", address = "127.0.0.1:9090", http = (), service = "preview")]
);
