// base types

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

// world process-only-spawn
export interface WalosProcessProcessOnlySpawn extends WalosProcessSpawn {
  /* types
  WalosProcessIndex
  */

  // funcs
  f(): string;
}

// interface spawn
export interface WalosProcessSpawn {
  /* types
  WalosProcessSpawnSpawnHandle
  */

  // funcs
  spawn(path: string, args: Array<string>, env: Array<string>): Result<Own<WalosProcessSpawnSpawnHandle>, string>;
}

// resource type spawn-handle
export interface WalosProcessSpawnSpawnHandle {
  // funcs
  terminate(): Feature<void>;
}
