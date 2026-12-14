import { getApiErrorMessage } from "./api-error-message";

describe("motivos de rechazo al eliminar documentos", () => {
  const fallback = "No fue posible eliminar el documento.";

  test("muestra el motivo de permisos devuelto por Django REST", () => {
    const reason = "La configuración documental prohíbe eliminar este tipo de documento.";
    expect(getApiErrorMessage({ detail: reason }, fallback)).toBe(reason);
  });

  test("muestra errores de almacenamiento enviados como lista", () => {
    const reason = "No fue posible eliminar el archivo almacenado. El documento se conserva.";
    expect(getApiErrorMessage([reason], fallback)).toBe(reason);
  });

  test("conserva el detalle junto al mensaje de una respuesta estándar", () => {
    expect(getApiErrorMessage({ success: false, message: "Eliminación rechazada", data: {
      non_field_errors: ["El archivo está vinculado a otros registros y debe conservarse."],
    } }, fallback)).toContain("El archivo está vinculado a otros registros y debe conservarse.");
  });

  test("usa el mensaje alternativo ante una respuesta sin detalle", () => {
    expect(getApiErrorMessage(null, fallback)).toBe(fallback);
    expect(getApiErrorMessage({}, fallback)).toBe(fallback);
  });
});
