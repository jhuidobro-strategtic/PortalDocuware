import { findVehicleByPlate, VehicleCostCenters } from "./vehicleCostCenters";

const vehicle = (id: number, code: number): VehicleCostCenters => ({
  idvehiculo: id, placa: "AMR702", no_vehiculo: "AMR-702",
  centro_costo_1: { centroid: code, centrocodigo: "03TN00056", descripcion: "Remolcador" },
  centro_costo_2: { centroid: 2, centrocodigo: "930000000", descripcion: "Transportes" },
});

test("accepts repeated historical plates only with the same cost centers", () => {
  const first = vehicle(1, 10);
  expect(findVehicleByPlate("amr-702", [first, vehicle(2, 10)])).toBe(first);
  expect(findVehicleByPlate("AMR 702", [first, vehicle(2, 11)])).toBeUndefined();
  expect(findVehicleByPlate("OTHER", [first])).toBeUndefined();
});
