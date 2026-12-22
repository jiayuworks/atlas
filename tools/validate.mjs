import { readPack } from "./pack.mjs";
try {
  const { dir, pack } = readPack();
  console.log(
    dir,
    pack.title,
    pack.regions.length + " regions",
    pack.organizations.length + " organizations",
    pack.people.length + " people",
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
