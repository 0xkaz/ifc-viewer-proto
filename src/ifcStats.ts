export interface IfcGlobalIdEntry {
  expressId: number;
  type: string;
  globalId: string;
  name: string | null;
}

export interface IfcStats {
  schema: string[];
  storeyCount: number;
  wallStandardCaseCount: number;
  spaceCount: number;
  hasMilliLengthUnit: boolean;
  units: string[];
  globalIds: IfcGlobalIdEntry[];
}

export interface GoldenExpectationResult {
  key: "storeys" | "walls" | "spaces" | "milliUnit";
  label: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export const GOLDEN_HOUSE_EXPECTATIONS = {
  storeyCount: 2,
  wallStandardCaseCount: 9,
  spaceCount: 4,
  hasMilliLengthUnit: true,
} as const;

const IFC_DISPLAY_NAMES: Record<string, string> = {
  IFCBUILDING: "IfcBuilding",
  IFCBUILDINGSTOREY: "IfcBuildingStorey",
  IFCPROJECT: "IfcProject",
  IFCRELAGGREGATES: "IfcRelAggregates",
  IFCRELCONTAINEDINSPATIALSTRUCTURE: "IfcRelContainedInSpatialStructure",
  IFCSITE: "IfcSite",
  IFCSPACE: "IfcSpace",
  IFCWALLSTANDARDCASE: "IfcWallStandardCase",
};

interface IfcEntity {
  expressId: number;
  type: string;
  args: string[];
}

export function extractIfcStats(source: string): IfcStats {
  const entities = parseIfcEntities(source);
  const schema = extractSchema(source);
  const units: string[] = [];
  const globalIds: IfcGlobalIdEntry[] = [];

  let storeyCount = 0;
  let wallStandardCaseCount = 0;
  let spaceCount = 0;
  let hasMilliLengthUnit = false;

  for (const entity of entities) {
    if (entity.type === "IFCBUILDINGSTOREY") storeyCount += 1;
    if (entity.type === "IFCWALLSTANDARDCASE") wallStandardCaseCount += 1;
    if (entity.type === "IFCSPACE") spaceCount += 1;

    if (entity.type === "IFCSIUNIT") {
      const normalizedArgs = entity.args.map((arg) => arg.trim().toUpperCase());
      const label = normalizedArgs.filter((arg) => arg.startsWith(".") && arg.endsWith(".")).join(" ");

      if (label) units.push(label);
      if (
        normalizedArgs.includes(".LENGTHUNIT.") &&
        normalizedArgs.includes(".MILLI.") &&
        normalizedArgs.includes(".METRE.")
      ) {
        hasMilliLengthUnit = true;
      }
    }

    const globalId = readStepString(entity.args[0]);
    if (globalId) {
      globalIds.push({
        expressId: entity.expressId,
        type: toIfcDisplayName(entity.type),
        globalId,
        name: readStepString(entity.args[2]),
      });
    }
  }

  return {
    schema,
    storeyCount,
    wallStandardCaseCount,
    spaceCount,
    hasMilliLengthUnit,
    units,
    globalIds,
  };
}

export function compareWithGoldenExpectations(stats: IfcStats): GoldenExpectationResult[] {
  return [
    {
      key: "storeys",
      label: "Storeys",
      expected: String(GOLDEN_HOUSE_EXPECTATIONS.storeyCount),
      actual: String(stats.storeyCount),
      passed: stats.storeyCount === GOLDEN_HOUSE_EXPECTATIONS.storeyCount,
    },
    {
      key: "walls",
      label: "IfcWallStandardCase",
      expected: String(GOLDEN_HOUSE_EXPECTATIONS.wallStandardCaseCount),
      actual: String(stats.wallStandardCaseCount),
      passed: stats.wallStandardCaseCount === GOLDEN_HOUSE_EXPECTATIONS.wallStandardCaseCount,
    },
    {
      key: "spaces",
      label: "IfcSpace",
      expected: String(GOLDEN_HOUSE_EXPECTATIONS.spaceCount),
      actual: String(stats.spaceCount),
      passed: stats.spaceCount === GOLDEN_HOUSE_EXPECTATIONS.spaceCount,
    },
    {
      key: "milliUnit",
      label: "MILLI length unit",
      expected: "present",
      actual: stats.hasMilliLengthUnit ? "present" : "missing",
      passed: stats.hasMilliLengthUnit === GOLDEN_HOUSE_EXPECTATIONS.hasMilliLengthUnit,
    },
  ];
}

function parseIfcEntities(source: string): IfcEntity[] {
  return collectStepEntityRecords(source)
    .map((record) => {
      const match = record.match(/^#(\d+)\s*=\s*([A-Z0-9_]+)\s*\(([\s\S]*)\)\s*;$/i);
      if (!match) return null;

      return {
        expressId: Number(match[1]),
        type: match[2].toUpperCase(),
        args: splitTopLevelArgs(match[3]),
      };
    })
    .filter((entity): entity is IfcEntity => entity !== null);
}

function collectStepEntityRecords(source: string): string[] {
  const records: string[] = [];
  let start = -1;
  let depth = 0;
  let inString = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];

    if (start === -1) {
      if (char === "#") {
        start = index;
        depth = 0;
        inString = false;
      }
      continue;
    }

    if (char === "'" && inString && next === "'") {
      index += 1;
      continue;
    }

    if (char === "'") {
      inString = !inString;
      continue;
    }

    if (!inString) {
      if (char === "(") depth += 1;
      if (char === ")") depth = Math.max(0, depth - 1);

      if (char === ";" && depth === 0) {
        records.push(source.slice(start, index + 1).replace(/\s+/g, " ").trim());
        start = -1;
      }
    }
  }

  return records;
}

function splitTopLevelArgs(argsSource: string): string[] {
  const args: string[] = [];
  let start = 0;
  let depth = 0;
  let inString = false;

  for (let index = 0; index < argsSource.length; index += 1) {
    const char = argsSource[index];
    const next = argsSource[index + 1];

    if (char === "'" && inString && next === "'") {
      index += 1;
      continue;
    }

    if (char === "'") {
      inString = !inString;
      continue;
    }

    if (!inString) {
      if (char === "(") depth += 1;
      if (char === ")") depth = Math.max(0, depth - 1);

      if (char === "," && depth === 0) {
        args.push(argsSource.slice(start, index).trim());
        start = index + 1;
      }
    }
  }

  args.push(argsSource.slice(start).trim());
  return args;
}

function extractSchema(source: string): string[] {
  const match = source.match(/FILE_SCHEMA\s*\(\s*\(([\s\S]*?)\)\s*\)\s*;/i);
  if (!match) return [];

  return splitTopLevelArgs(match[1])
    .map((arg) => readStepString(arg))
    .filter((schema): schema is string => schema !== null);
}

function readStepString(value: string | undefined): string | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (!trimmed.startsWith("'")) return null;

  let result = "";
  for (let index = 1; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    const next = trimmed[index + 1];

    if (char === "'" && next === "'") {
      result += "'";
      index += 1;
      continue;
    }

    if (char === "'") {
      return decodeIfcString(result);
    }

    result += char;
  }

  return decodeIfcString(result);
}

function decodeIfcString(value: string): string {
  return value
    .replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g, (_match, hex: string) => decodeUtf16Hex(hex))
    .replace(/\\X\\([0-9A-Fa-f]{2})/g, (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

function decodeUtf16Hex(hex: string): string {
  const codeUnits: number[] = [];

  for (let index = 0; index + 3 < hex.length; index += 4) {
    codeUnits.push(Number.parseInt(hex.slice(index, index + 4), 16));
  }

  return String.fromCharCode(...codeUnits);
}

function toIfcDisplayName(type: string): string {
  return IFC_DISPLAY_NAMES[type] ?? type;
}
