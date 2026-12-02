import { $ } from "bun";
import {
  wit as wit_schema,
  type WitInterface,
  type WitPackageId,
  type WitType,
  type WitTypeDef,
  type WitTypeId,
  type WitWorld,
} from "./json_types";
import * as v from "valibot";
import { parseArgs } from "util";
import { camelCase, pascalCase } from "change-case";

const ethrow = (err?: Error): never => {
  throw err ?? new Error("error happened");
};

const { values } = parseArgs({
  args: process.argv.slice(2),
  strict: true,
  options: {
    wit: {
      type: "string",
      short: "w",
      default: ".",
    },
    output: {
      type: "string",
      short: "o",
      default: "./generated.ts",
    },
  },
});

const wit_path = values.wit ?? ethrow(new Error("wit path needed with -w"));
const output = values.output ?? ethrow(new Error("output path needed with -o"));

const wit_json = await $`wasm-tools component wit ${wit_path} --json`.json();
let wit = v.parse(wit_schema, wit_json);

let generated = "";

// Generate base type
const baseType = `// base types

export type Result<T, E> = ResultOK<T> | ResultErr<E>;
export interface ResultOK<T> { kind: "ok", value: T };
export interface ResultErr<E> { kind: "err", value: E };

export type Option<T> = OptionSome<T> | OptionNone;
export interface OptionSome<T> { kind: "some", value: T };
export interface OptionNone { kind: "none" };

export type S8 = number;
export type S16 = number;
export type S32 = number;
export type S64 = bigint;

export type U8 = number;
export type U16 = number;
export type U32 = number;
export type U64 = bigint;

export type F32 = number;
export type F64 = number;

export type Char = string;

export type Own<T> = T;
export type Borrow<T> = T;

export type Feature<T> = Promise<T>

export type StreamReadable<T> = ReadableStream<T>;
export type StreamWritable<T> = WritableStream<T>;

`;

generated += baseType;

interface GeneratedFunc {
  name: string;
  args: [string, string][];
  result: string | undefined;
}

function generateWorld(world: WitWorld): string {
  let interfaces: string[] = [];
  let types: string[] = [];
  let funcs: GeneratedFunc[] = [];

  for (const k in world.imports) {
    const item = world.imports[k]!;

    if ("type" in item) {
      const id = item.type;
      const ty = wit.types[id] ?? ethrow(new Error(`type ${id} not found`));
      const typeName =
        generatePrefixFromPackage(world.package ?? ethrow()) +
        pascalCase(ty.name ?? ethrow(new Error(`type ${id} has no name`)));
      types.push(typeName);
      continue;
    } else if ("interface" in item) {
      const id = item.interface.id;
      const iface = wit.interfaces[id] ?? ethrow(new Error(`interface ${id} not found`));
      const interfaceName =
        generatePrefixFromPackage(world.package ?? ethrow()) + pascalCase(iface.name);
      interfaces.push(interfaceName);
      continue;
    } else if ("function" in item) {
      const func = item.function;

      funcs.push({
        name: camelCase(func.name),
        args: func.params.map((p) => [camelCase(p.name), generateTypeName(p.type)]),
        result: func.result ? generateTypeName(func.result) : undefined,
      });
      continue;
    } else {
      throw new Error(`unknown world item kind`);
    }
  }

  // ignore world.exports

  const interfaceName =
    generatePrefixFromPackage(world.package ?? ethrow()) + pascalCase(world.name);
  return `// world ${world.name}
export interface ${interfaceName} ${interfaces.length > 0 ? `extends ${interfaces.join(", ")}` : ""} {
  ${
    types.length > 0
      ? `/* types
  ${types.join("\n  ")}
  */`
      : ""
  }

  ${
    funcs.length > 0
      ? `// funcs
  ${funcs.map((f) => `${f.name}(${f.args.map(([name, type]) => `${name}: ${type}`).join(", ")}): ${f.result ?? "void"};`).join("\n  ")}`
      : ""
  }
}
`;
}

function generateInterface(i: WitInterface): string {
  let types: string[] = [];
  let funcs: GeneratedFunc[] = [];

  for (const k in i.types) {
    const id = i.types[k]!;
    const ty = resolveTypeId(id);
    types.push(ty);
  }

  for (const k in i.functions) {
    const func = i.functions[k]!;

    if (func.kind !== "freestanding" && func.kind !== "async-freestanding") {
      continue;
    }

    funcs.push({
      name: camelCase(func.name),
      args: func.params.map((p) => [camelCase(p.name), generateTypeName(p.type)]),
      result: func.result ? generateTypeName(func.result) : undefined,
    });
  }

  return `// interface ${i.name}
export interface ${generatePrefixFromPackage(i.package ?? ethrow()) + pascalCase(i.name)} {
  ${
    types.length > 0
      ? `/* types
  ${types.join("\n  ")}
  */`
      : ""
  }

  ${
    funcs.length > 0
      ? `// funcs
  ${funcs.map((f) => `${f.name}(${f.args.map(([name, type]) => `${name}: ${type}`).join(", ")}): ${f.result ?? "void"};`).join("\n  ")}`
      : ""
  }
}
`;
}

function generateType(id: WitTypeId): string | undefined {
  const ty = wit.types[id] ?? ethrow(new Error(`type ${id} not found`));

  if (ty.name === null) {
    return undefined;
  }

  if (ty.owner === null) {
    return undefined;
  }

  if (ty.kind === "resource") {
    return generateResourceType(ty, id);
  } else {
    // return generateTypeName(ty.ty);
  }
}

function generateResourceType(ty: WitTypeDef, id: WitTypeId): string | undefined {
  if (ty.name === null) {
    return undefined;
  }

  if (ty.owner === null) {
    return undefined;
  }

  let prefix = "";
  if ("world" in ty.owner) {
    const world =
      wit.worlds[ty.owner.world] ?? ethrow(new Error(`world ${ty.owner.world} not found`));
    prefix = generatePrefixFromPackage(world.package ?? ethrow()) + pascalCase(world.name);
  } else if ("interface" in ty.owner) {
    const iface =
      wit.interfaces[ty.owner.interface] ??
      ethrow(new Error(`interface ${ty.owner.interface} not found`));
    prefix = generatePrefixFromPackage(iface.package ?? ethrow()) + pascalCase(iface.name);
  }

  const methods = wit.interfaces
    .flatMap((i) => Object.entries(i.functions).map((f) => f[1]))
    .filter((f) => typeof f.kind === "object" && Object.entries(f.kind).find((f2) => f2[1] === id));

  let funcs: GeneratedFunc[] = [];

  for (const func of methods) {
    if (typeof func.kind !== "object") {
      continue;
    }

    const name = camelCase(removeMethodNamePrefix(func.name));
    const args = func.params
      .map((p) => {
        if (p.name === "self") {
          return undefined;
        }
        return [camelCase(p.name), generateTypeName(p.type)] as [string, string];
      })
      .filter((p) => p !== undefined);

    let result;
    if ("method" in func.kind) {
      result = func.result !== undefined ? generateTypeName(func.result) : undefined;
    } else if ("async-method" in func.kind) {
      result =
        func.result !== undefined ? `Feature<${generateTypeName(func.result)}>` : "Feature<void>";
    } else {
      throw new Error("Not implemented yet: many kinds of method");
    }

    funcs.push({ name, args, result });
  }

  return `// resource type ${ty.name}
export interface ${prefix + pascalCase(ty.name)} {
  ${
    funcs.length > 0
      ? `// funcs
  ${funcs.map((f) => `${f.name}(${f.args.map(([name, type]) => `${name}: ${type}`).join(", ")}): ${f.result ?? "void"};`).join("\n  ")}`
      : ""
  }
}
`;
}

function removeMethodNamePrefix(name: string): string {
  return name.slice(name.lastIndexOf(".") + 1);
}

function generateTypeName(ty: WitType): string {
  switch (ty) {
    case "bool":
      return "boolean";
    case "u8":
      return "U8";
    case "u16":
      return "U16";
    case "u32":
      return "U32";
    case "u64":
      return "U64";
    case "s8":
      return "S8";
    case "s16":
      return "S16";
    case "s32":
      return "S32";
    case "s64":
      return "S64";
    case "f32":
      return "F32";
    case "f64":
      return "F64";
    case "char":
      return "Char";
    case "string":
      return "string";
    default:
      return resolveTypeId(ty);
  }
}

function resolveTypeId(id: WitTypeId): string {
  const ty = wit.types[id] ?? ethrow(new Error(`type ${id} not found`));
  if (ty.name !== null) {
    if (ty.owner === null) {
      throw new Error(`type ${id} has no owner but have name`);
    }

    if ("world" in ty.owner) {
      const world =
        wit.worlds[ty.owner.world] ?? ethrow(new Error(`world ${ty.owner.world} not found`));
      return (
        generatePrefixFromPackage(world.package ?? ethrow()) +
        pascalCase(world.name) +
        pascalCase(ty.name)
      );
    } else if ("interface" in ty.owner) {
      const iface =
        wit.interfaces[ty.owner.interface] ??
        ethrow(new Error(`interface ${ty.owner.interface} not found`));
      return (
        generatePrefixFromPackage(iface.package ?? ethrow()) +
        pascalCase(iface.name) +
        pascalCase(ty.name)
      );
    }
  }

  if (
    ty.kind === "resource" ||
    "record" in ty.kind ||
    "flags" in ty.kind ||
    "variant" in ty.kind ||
    "enum" in ty.kind
  ) {
    throw new Error(`type ${id} is defined type, but does not have name`);
  } else if ("handle" in ty.kind) {
    if ("own" in ty.kind.handle) {
      return `Own<${generateTypeName(ty.kind.handle.own)}>`;
    } else {
      return `Borrow<${generateTypeName(ty.kind.handle.borrow)}>`;
    }
  } else if ("tuple" in ty.kind) {
    return `[${ty.kind.tuple.types.map((t) => generateTypeName(t)).join(", ")}]`;
  } else if ("option" in ty.kind) {
    return `Option<${generateTypeName(ty.kind.option)}>`;
  } else if ("result" in ty.kind) {
    return `Result<${ty.kind.result.ok ? generateTypeName(ty.kind.result.ok) : "undefined"}, ${ty.kind.result.err ? generateTypeName(ty.kind.result.err) : "undefined"}>`;
  } else if ("list" in ty.kind) {
    return `Array<${generateTypeName(ty.kind.list)}>`;
  } else if ("map" in ty.kind) {
    return `Map<${generateTypeName(ty.kind.map[0])}, ${generateTypeName(ty.kind.map[1])}>`;
  } else if ("fixed-length-list" in ty.kind) {
    throw new Error("Not implemented yet: fixed length list");
  } else if ("type" in ty.kind) {
    return generateTypeName(ty.kind.type);
  }

  throw new Error("unreachable");
}

function generatePrefixFromPackage(id: WitPackageId): string {
  const pkg = wit.packages[id] ?? ethrow(new Error(`package ${id} not found`));
  const rawName = pkg.name;
  const colonIndex = rawName.indexOf(":");
  const atmarkIndex = rawName.indexOf("@");

  const namespace = colonIndex !== -1 ? rawName.substring(0, colonIndex) : "";
  const name =
    atmarkIndex !== -1
      ? rawName.substring(colonIndex + 1, atmarkIndex)
      : rawName.substring(colonIndex + 1);

  return `${pascalCase(namespace)}${pascalCase(name)}`;
}

// generate worlds
generated += wit.worlds.map((w) => generateWorld(w)).join("\n");
generated += "\n";
// generate interfaces
generated += wit.interfaces.map((i) => generateInterface(i)).join("\n");
generated += "\n";
// generate types
generated += wit.types
  .keys()
  .map((id) => generateType(id))
  .filter((t) => t !== undefined)
  .toArray()
  .join("\n");

await Bun.write(output, generated);
