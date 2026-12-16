import axios from "axios";

function resolveApiBaseUrl(configuredBaseUrl = "/api") {
  const baseUrl = configuredBaseUrl.trim().replace(/\/+$/, "");
  if (!baseUrl || baseUrl === "/") {
    return "/api";
  }

  if (/^https?:\/\//i.test(baseUrl)) {
    const url = new URL(baseUrl);
    if (url.pathname === "/" || url.pathname === "") {
      url.pathname = "/api";
    }
    return url.toString().replace(/\/$/, "");
  }

  return baseUrl;
}

const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10_000,
  withCredentials: true,
});

let csrfToken = null;

export function setCsrfToken(token) {
  csrfToken = token;
}

apiClient.interceptors.request.use((config) => {
  if (
    csrfToken &&
    !["get", "head", "options"].includes(config.method?.toLowerCase() ?? "get")
  ) {
    config.headers["X-CSRF-Token"] = csrfToken;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url ?? "";
    if (
      error.response?.status === 401 &&
      !url.startsWith("/auth/login") &&
      !url.startsWith("/auth/setup")
    ) {
      window.dispatchEvent(new Event("auth:unauthorized"));
    }
    return Promise.reject(error);
  },
);

export const authApi = {
  async session() {
    const response = await apiClient.get("/auth/session");
    return response.data;
  },

  async setup(values) {
    const response = await apiClient.post("/auth/setup", values);
    return response.data;
  },

  async login(values) {
    const response = await apiClient.post("/auth/login", values);
    return response.data;
  },

  async logout() {
    await apiClient.post("/auth/logout");
  },
};

export async function checkApiHealth() {
  try {
    const response = await apiClient.get("/health");
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(
        error.response
          ? `Health check failed with status ${error.response.status}.`
          : "Unable to reach the backend.",
      );
    }

    throw error;
  }
}

function getApiError(error, fallbackMessage) {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ??
      error.response?.data?.error ??
      fallbackMessage
    );
  }

  return fallbackMessage;
}

export const cowApi = {
  async list() {
    try {
      const response = await apiClient.get("/cows");
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load cows."));
    }
  },

  async get(id) {
    try {
      const response = await apiClient.get(`/cows/${id}`);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load cow details."));
    }
  },

  async create(formValues, photo) {
    try {
      const formData = buildCowFormData(formValues, photo);
      const response = await apiClient.post("/cows", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to register the cow."));
    }
  },

  async update(id, formValues, photo) {
    try {
      const formData = buildCowFormData(formValues, photo);
      const response = await apiClient.put(`/cows/${id}`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to update the cow."));
    }
  },

  async delete(id) {
    try {
      const response = await apiClient.delete(`/cows/${id}`);
      if (!response.data?.success) {
        throw new Error(
          response.data?.message ?? "Unable to delete the cow.",
        );
      }
    } catch (error) {
      if (error instanceof Error && !axios.isAxiosError(error)) {
        throw error;
      }
      throw new Error(getApiError(error, "Unable to delete the cow."));
    }
  },
};

export const milkApi = {
  async list(filters = {}) {
    try {
      const response = await apiClient.get("/milk", { params: filters });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load milk records."));
    }
  },

  async get(id) {
    try {
      const response = await apiClient.get(`/milk/${id}`);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load the milk record."));
    }
  },

  async create(values) {
    try {
      const response = await apiClient.post("/milk", values);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to save the milk record."));
    }
  },

  async update(id, values) {
    try {
      const response = await apiClient.put(`/milk/${id}`, values);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to update the milk record."));
    }
  },

  async delete(id) {
    try {
      await apiClient.delete(`/milk/${id}`);
    } catch (error) {
      throw new Error(getApiError(error, "Unable to delete the milk record."));
    }
  },

  async bulk(records) {
    try {
      const response = await apiClient.post("/milk/bulk", { records });
      return response.data;
    } catch (error) {
      if (
        axios.isAxiosError(error) &&
        error.response?.data?.data?.failures
      ) {
        return error.response.data;
      }
      throw new Error(getApiError(error, "Unable to save weekly milk records."));
    }
  },

  async processBill(file) {
    try {
      const formData = new FormData();
      formData.append("bill", file);
      const response = await apiClient.post("/milk/bill-uploads", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 180_000,
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to process the milk bill."));
    }
  },

  async confirmBill(uploadId, records) {
    try {
      const response = await apiClient.post(
        `/milk/bill-uploads/${uploadId}/confirm`,
        { records },
      );
      return response.data;
    } catch (error) {
      if (
        axios.isAxiosError(error) &&
        error.response?.data?.data?.failures
      ) {
        return error.response.data;
      }
      throw new Error(getApiError(error, "Unable to save confirmed milk records."));
    }
  },

  async cancelBill(uploadId) {
    try {
      await apiClient.delete(`/milk/bill-uploads/${uploadId}`);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return;
      }
      throw new Error(getApiError(error, "Unable to remove the temporary bill image."));
    }
  },

  async summary(date) {
    try {
      const response = await apiClient.get("/milk/summary", {
        params: { date },
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load the milk summary."));
    }
  },
};

export const cowExpenseApi = {
  async list(filters = {}) {
    try {
      const response = await apiClient.get("/cow-expenses", { params: filters });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load cow expenses."));
    }
  },

  async get(id) {
    try {
      const response = await apiClient.get(`/cow-expenses/${id}`);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load the cow expense."));
    }
  },

  async create(values) {
    try {
      const response = await apiClient.post("/cow-expenses", values);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to save the cow expense."));
    }
  },

  async update(id, values) {
    try {
      const response = await apiClient.put(`/cow-expenses/${id}`, values);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to update the cow expense."));
    }
  },

  async delete(id) {
    try {
      const response = await apiClient.delete(`/cow-expenses/${id}`);
      if (!response.data?.success) {
        throw new Error(
          response.data?.message ?? "Unable to delete the cow expense.",
        );
      }
    } catch (error) {
      if (error instanceof Error && !axios.isAxiosError(error)) {
        throw error;
      }
      throw new Error(getApiError(error, "Unable to delete the cow expense."));
    }
  },

  async summary(filters = {}) {
    try {
      const response = await apiClient.get("/cow-expenses/summary", {
        params: filters,
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load cow expense totals."));
    }
  },
};

export const goatFinanceApi = {
  async list(type, filters = {}) {
    try {
      const path = type === "income" ? "/goat-income" : "/goat-expenses";
      const response = await apiClient.get(path, { params: filters });
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(
          error,
          type === "income"
            ? "Unable to load goat income."
            : "Unable to load goat expenses.",
        ),
      );
    }
  },

  async create(type, values) {
    try {
      const path = type === "income" ? "/goat-income" : "/goat-expenses";
      const response = await apiClient.post(path, values);
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to save the goat transaction."));
    }
  },

  async update(type, id, values) {
    try {
      const path = type === "income" ? "/goat-income" : "/goat-expenses";
      const response = await apiClient.put(`${path}/${id}`, values);
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to update the goat transaction."),
      );
    }
  },

  async delete(type, id) {
    try {
      const path = type === "income" ? "/goat-income" : "/goat-expenses";
      await apiClient.delete(`${path}/${id}`);
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to delete the goat transaction."),
      );
    }
  },
};

export const financeApi = {
  async summary(filters = {}) {
    try {
      const response = await apiClient.get("/finance/summary", {
        params: filters,
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load farm finances."));
    }
  },

  async trends(filters = {}) {
    try {
      const response = await apiClient.get("/finance/trends", {
        params: filters,
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load financial trends."));
    }
  },
};

export const inseminationApi = {
  async list(cowId) {
    try {
      const response = await apiClient.get(
        `/cows/${cowId}/inseminations`,
      );
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to load insemination history."),
      );
    }
  },

  async create(cowId, values) {
    try {
      const response = await apiClient.post(
        `/cows/${cowId}/inseminations`,
        values,
      );
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to save the insemination record."),
      );
    }
  },

  async update(id, values) {
    try {
      const response = await apiClient.put(`/inseminations/${id}`, values);
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to update the insemination record."),
      );
    }
  },

  async delete(id) {
    try {
      await apiClient.delete(`/inseminations/${id}`);
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to delete the insemination record."),
      );
    }
  },
};

export const semenColourMappingApi = {
  async list() {
    try {
      const response = await apiClient.get("/semen-colour-mappings");
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load colour mappings."));
    }
  },

  async create(values) {
    try {
      const response = await apiClient.post(
        "/semen-colour-mappings",
        values,
      );
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to save the colour mapping."));
    }
  },

  async update(id, values) {
    try {
      const response = await apiClient.put(
        `/semen-colour-mappings/${id}`,
        values,
      );
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to update the colour mapping."),
      );
    }
  },

  async delete(id) {
    try {
      await apiClient.delete(`/semen-colour-mappings/${id}`);
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to delete the colour mapping."),
      );
    }
  },
};

export const cowRelationshipApi = {
  async get(cowId) {
    try {
      const response = await apiClient.get(`/cows/${cowId}/relationships`);
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to load mother and calf information."),
      );
    }
  },

  async link(motherId, calfId) {
    try {
      const response = await apiClient.post(`/cows/${motherId}/calves`, {
        calfId,
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to link the calf."));
    }
  },

  async unlink(motherId, calfId) {
    try {
      const response = await apiClient.delete(
        `/cows/${motherId}/calves/${calfId}`,
      );
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to unlink the calf."));
    }
  },
};

function createOperationId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const goatCountApi = {
  async get() {
    try {
      const response = await apiClient.get("/goat-count");
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load goat count."));
    }
  },

  async history() {
    try {
      const response = await apiClient.get("/goat-count/history");
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to load goat count history."));
    }
  },

  async inventoryHistory(animalType) {
    try {
      const response = await apiClient.get(
        `/goat-count/history/${animalType}`,
      );
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to load goat inventory history."),
      );
    }
  },

  async updateInventory(animalType, action, count, notes) {
    try {
      const path = `/goat-count/${animalType}`;
      const body = { count, notes, operationId: createOperationId() };
      const response =
        action === "edit"
          ? await apiClient.put(path, body)
          : await apiClient.post(`${path}/${action}`, body);
      return response.data.data;
    } catch (error) {
      throw new Error(
        getApiError(error, "Unable to update goat inventory."),
      );
    }
  },

  async add(count, notes) {
    try {
      const response = await apiClient.post("/goat-count/add", {
        count,
        notes,
        operationId: createOperationId(),
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to add goats."));
    }
  },

  async decrease(count, notes) {
    try {
      const response = await apiClient.post("/goat-count/decrease", {
        count,
        notes,
        operationId: createOperationId(),
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to decrease goat count."));
    }
  },

  async edit(count, notes) {
    try {
      const response = await apiClient.put("/goat-count", {
        count,
        notes,
        operationId: createOperationId(),
      });
      return response.data.data;
    } catch (error) {
      throw new Error(getApiError(error, "Unable to edit goat count."));
    }
  },
};

function buildCowFormData(formValues, photo) {
  const formData = new FormData();

  Object.entries(formValues).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      formData.append(key, String(value));
    }
  });

  if (photo) {
    formData.append("photo", photo);
  }

  return formData;
}

