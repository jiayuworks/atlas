import Ajv from "ajv";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validate } from "../src/schema.js";
const ajv = new Ajv();
const compile = (name) =>
  ajv.compile(
    JSON.parse(readFileSync(resolve("schemas", name + ".schema.json"), "utf8")),
  );
const metadata = compile("atlas"),
  boundaries = compile("geometry");
function verify(file, rule, data) {
  if (rule(data)) return;
  const { instancePath, message, params } = rule.errors[0];
  const field = params.additionalProperty ?? params.missingProperty;
  throw Error(
    file +
      instancePath +
      (field ? "/" + field : "") +
      " — " +
      message +
      ". Compare this field with data/demo/" +
      file +
      ".",
  );
}
export function readPack(name = process.env.ATLAS_PACK ?? "demo") {
  if (!/^[a-zA-Z][\w-]*$/.test(name))
    throw Error("ATLAS_PACK must be one directory name under data/");
  const dir = resolve("data", name);
  const read = (f) => {
    const path = resolve(dir, f);
    if (!existsSync(path))
      throw Error(
        "Missing " +
          path +
          ". Supply the file or run npm run create:pack -- " +
          name +
          " for a new pack.",
      );
    return readFileSync(path);
  };
  const json = (f) => {
    try {
      return JSON.parse(read(f).toString("utf8"));
    } catch (e) {
      throw Error(f + " — " + e.message);
    }
  };
  const pack = json("atlas.json");
  const geometry = json("geometry.json");
  validate(pack, geometry);
  verify("atlas.json", metadata, pack);
  verify("geometry.json", boundaries, geometry);
  const png = read("z.png");
  if (
    png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    png.length < 33 ||
    png.readUInt32BE(16) !== 1001 ||
    png.readUInt32BE(20) !== 751
  )
    throw Error("z.png requires 1001 × 751 PNG");
  const jpg = read("map.jpg");
  if (
    jpg[0] !== 255 ||
    jpg[1] !== 216 ||
    jpg.at(-2) !== 255 ||
    jpg.at(-1) !== 217
  )
    throw Error("map.jpg requires JPEG");
  let logo = null;
  if (existsSync(resolve(dir, "logo.png"))) {
    const image = read("logo.png");
    if (
      image.length > 524288 ||
      image.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
    )
      throw Error("logo.png must be a PNG up to 512 KiB.");
    logo = "data:image/png;base64," + image.toString("base64");
  }
  return { dir, pack, logo };
}
