export type AppServices = {
  mode: "production" | "review";
  dataProvider: "production" | "fixtures";
  externalWritesEnabled: boolean;
  phone: { kind: "manual-tel" | "simulated" };
  salesforce: { kind: "local-preparation" | "disabled-mock" };
  notifications: { kind: "not-configured" | "simulated" };
};

export const productionServices: AppServices = {
  mode: "production",
  dataProvider: "production",
  externalWritesEnabled: true,
  phone: { kind: "manual-tel" },
  salesforce: { kind: "local-preparation" },
  notifications: { kind: "not-configured" },
};

export const reviewServices: AppServices = {
  mode: "review",
  dataProvider: "fixtures",
  externalWritesEnabled: false,
  phone: { kind: "simulated" },
  salesforce: { kind: "disabled-mock" },
  notifications: { kind: "simulated" },
};
