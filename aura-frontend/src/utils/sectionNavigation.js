export function sameSectionId(a, b) {
  return (
    a !== null &&
    a !== undefined &&
    a !== "" &&
    b !== null &&
    b !== undefined &&
    b !== "" &&
    String(a) === String(b)
  );
}

export function resolveSection(
  components = [],
  componentId
) {
  if (!componentId) {
    return null;
  }

  return (
    components.find(
      (component) =>
        !component.archived &&
        sameSectionId(component.id, componentId)
    ) || null
  );
}

export function sectionRoute(path, componentId) {
  if (!componentId) {
    return path;
  }

  const [pathname, search = ""] = path.split("?");

  const params = new URLSearchParams(search);

  params.set("componentId", String(componentId));

  return `${pathname}?${params.toString()}`;
}

export function sectionDetailsRoute(componentId) {
  if (!componentId) {
    return "/dashboard/components/list";
  }

  const params = new URLSearchParams({
    id: String(componentId),
  });

  return `/dashboard/components/details?${params}`;
}

export function filterSectionRecords(
  records = [],
  componentId
) {
  if (!componentId) {
    return records;
  }

  return records.filter(
    (record) =>
      sameSectionId(
        record.componentId,
        componentId
      )
  );
}