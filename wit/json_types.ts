import * as v from "valibot";

const witWorldId = v.number();
const witInterfaceId = v.number();
const witTypeId = v.number();
export type WitTypeId = v.InferOutput<typeof witTypeId>;
const witPackageId = v.number();
export type WitPackageId = v.InferOutput<typeof witPackageId>;

const witType = v.union([
  v.literal("bool"),
  v.literal("u8"),
  v.literal("u16"),
  v.literal("u32"),
  v.literal("u64"),
  v.literal("s8"),
  v.literal("s16"),
  v.literal("s32"),
  v.literal("s64"),
  v.literal("f32"),
  v.literal("f64"),
  v.literal("char"),
  v.literal("string"),
  witTypeId,
]);

export type WitType = v.InferOutput<typeof witType>;

const witFunction = v.object({
  name: v.string(),
  kind: v.union([
    v.literal("freestanding"),
    v.literal("async-freestanding"),
    v.literal("getter"),
    v.literal("setter"),
    v.object({ method: witTypeId }),
    v.object({ "async-method": witTypeId }),
    v.object({ "method-getter": witTypeId }),
    v.object({ "method-setter": witTypeId }),
    v.object({ static: witTypeId }),
    v.object({ "async-static": witTypeId }),
    v.object({ "static-getter": witTypeId }),
    v.object({ "static-setter": witTypeId }),
    v.object({ constructor: witTypeId }),
  ]),
  params: v.array(
    v.object({
      name: v.string(),
      type: witType,
    }),
  ),
  result: v.optional(witType),
});

export type WitFunction = v.InferOutput<typeof witFunction>;

const witWorldItem = v.union([
  v.object({
    interface: v.object({
      id: witInterfaceId,
    }),
  }),
  v.object({
    function: witFunction,
  }),
  v.object({
    type: witTypeId,
  }),
]);

const witWorld = v.object({
  name: v.string(),
  imports: v.record(v.string(), witWorldItem),
  exports: v.record(v.string(), witWorldItem),
  package: v.optional(witPackageId),
});

export type WitWorld = v.InferOutput<typeof witWorld>;

const witInterface = v.object({
  name: v.string(),
  types: v.record(v.string(), witTypeId),
  functions: v.record(v.string(), witFunction),
  package: v.optional(witPackageId),
});

export type WitInterface = v.InferOutput<typeof witInterface>;

const witTypeDef = v.object({
  name: v.union([v.string(), v.null()]),
  kind: v.union([
    v.object({
      record: v.object({
        fields: v.array(
          v.object({
            name: v.string(),
            ty: witType,
          }),
        ),
      }),
    }),
    v.literal("resource"),
    v.object({
      handle: v.union([
        v.object({
          own: witTypeId,
        }),
        v.object({
          borrow: witTypeId,
        }),
      ]),
    }),
    v.object({
      flags: v.object({
        flags: v.array(v.object({ name: v.string() })),
      }),
    }),
    v.object({
      tuple: v.object({
        types: v.array(witType),
      }),
    }),
    v.object({
      variant: v.object({
        cases: v.array(v.object({ name: v.string(), ty: v.optional(witType) })),
      }),
    }),
    v.object({
      enum: v.object({
        cases: v.array(v.object({ name: v.string() })),
      }),
    }),
    v.object({
      option: witType,
    }),
    v.object({
      result: v.object({
        ok: v.optional(witType),
        err: v.optional(witType),
      }),
    }),
    v.object({
      list: witType,
    }),
    v.object({
      map: v.tuple([witType, witType]),
    }),
    v.object({
      "fixed-length-list": v.tuple([witType, v.number()]),
    }),
    v.object({
      future: v.optional(witType),
    }),
    v.object({
      stream: v.optional(witType),
    }),
    v.object({
      type: witType,
    }),
  ]),
  owner: v.union([
    v.object({
      world: witWorldId,
    }),
    v.object({
      interface: witInterfaceId,
    }),
    v.null(),
  ]),
});
export type WitTypeDef = v.InferOutput<typeof witTypeDef>;

const witPackage = v.object({
  name: v.string(),
  interfaces: v.record(v.string(), witInterfaceId),
  worlds: v.record(v.string(), witWorldId),
});

export const wit = v.object({
  worlds: v.array(witWorld),
  interfaces: v.array(witInterface),
  types: v.array(witTypeDef),
  packages: v.array(witPackage),
});

export type Wit = v.InferOutput<typeof wit>;
