import { gateway } from './gateway';
import { registrarEventoDiagnostico } from './diagnostico';

// Log de API para o diagnostico do reporte: rota sem query, status e
// duracao. GET de polling que deu certo e foi rapido nao entra, senao
// o anel vira so polling e perde o evento que importa.
function registrarApi(metodo: string, endpoint: string, status: number, inicio: number): void {
  const duracao = Date.now() - inicio;
  const rota = endpoint.split('?')[0];
  if (metodo === 'GET' && status >= 200 && status < 300 && duracao < 3000) return;
  registrarEventoDiagnostico(`${metodo} ${rota} -> ${status} em ${duracao}ms`, 'api');
}

interface RequestOptions {
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  signal?: AbortSignal;
}

interface ApiResponse<T = any> {
  ok: boolean;
  data?: T;
  error?: string;
  status: number;
  // Codigo estavel do corpo de erro, quando o backend manda um.
  codigo?: string;
  // Prazo de espera pedido pelo servidor (Retry-After ou corpo), em ms.
  retryAfterMs?: number;
}

// Retry-After vem em segundos ou data HTTP; o corpo pode trazer
// retryAfterSeconds/retryAfterMs. Qualquer formato invalido vira
// undefined e quem chama usa o atraso padrao dele.
function retryAfterMs(response: Response, errorData: any): number | undefined {
  const cabecalho = response.headers.get("retry-after");
  if (cabecalho) {
    const segundos = Number(cabecalho);
    if (Number.isFinite(segundos) && segundos >= 0) return segundos * 1000;
    const data = Date.parse(cabecalho);
    if (Number.isFinite(data)) return Math.max(0, data - Date.now());
  }
  if (errorData && typeof errorData === "object") {
    if (Number.isFinite(errorData.retryAfterMs) && errorData.retryAfterMs >= 0)
      return errorData.retryAfterMs;
    if (Number.isFinite(errorData.retryAfterSeconds) && errorData.retryAfterSeconds >= 0)
      return errorData.retryAfterSeconds * 1000;
  }
  return undefined;
}

async function handleResponse<T>(response: Response): Promise<ApiResponse<T>> {
  const contentType = response.headers.get("content-type");
  const isJson = contentType?.includes("application/json");

  if (!response.ok) {
    const errorData = isJson ? await response.json() : await response.text();
    return {
      ok: false,
      error:
        typeof errorData === "string"
          ? errorData
          : errorData?.message || "Erro na requisição",
      status: response.status,
      codigo:
        errorData && typeof errorData === "object"
          ? errorData.code || errorData.codigo || undefined
          : undefined,
      retryAfterMs: retryAfterMs(response, errorData),
    };
  }

  const data = isJson ? await response.json() : await response.text();
  return {
    ok: true,
    data,
    status: response.status,
  };
}

function buildUrl(
  endpoint: string,
  params?: Record<string, string | number | boolean>,
): string {
  const url = new URL(endpoint, gateway.base());
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.append(key, String(value));
    });
  }
  return url.toString();
}

export const api = {
  get: async <T = any>(
    endpoint: string,
    options?: RequestOptions,
  ): Promise<ApiResponse<T>> => {
    try {
      const inicio = Date.now();
      const url = buildUrl(endpoint, options?.params);
      const response = await gateway.request(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        signal: options?.signal,
      });
      registrarApi("GET", endpoint, response.status, inicio);
      return handleResponse<T>(response);
    } catch (error) {
      registrarApi("GET", endpoint, 0, inicio);
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Erro ao conectar com servidor",
        status: 0,
      };
    }
  },

  post: async <T = any>(
    endpoint: string,
    data?: any,
    options?: RequestOptions,
  ): Promise<ApiResponse<T>> => {
    try {
      const inicio = Date.now();
      const url = buildUrl(endpoint, options?.params);
      const response = await gateway.request(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: data ? JSON.stringify(data) : undefined,
        signal: options?.signal,
      });
      registrarApi("POST", endpoint, response.status, inicio);
      return handleResponse<T>(response);
    } catch (error) {
      registrarApi("POST", endpoint, 0, inicio);
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Erro ao conectar com servidor",
        status: 0,
      };
    }
  },

  put: async <T = any>(
    endpoint: string,
    data?: any,
    options?: RequestOptions,
  ): Promise<ApiResponse<T>> => {
    try {
      const inicio = Date.now();
      const url = buildUrl(endpoint, options?.params);
      const response = await gateway.request(url, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: data ? JSON.stringify(data) : undefined,
        signal: options?.signal,
      });
      registrarApi("PUT", endpoint, response.status, inicio);
      return handleResponse<T>(response);
    } catch (error) {
      registrarApi("PUT", endpoint, 0, inicio);
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Erro ao conectar com servidor",
        status: 0,
      };
    }
  },

  delete: async <T = any>(
    endpoint: string,
    options?: RequestOptions,
  ): Promise<ApiResponse<T>> => {
    try {
      const inicio = Date.now();
      const url = buildUrl(endpoint, options?.params);
      const response = await gateway.request(url, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
      });
      registrarApi("DELETE", endpoint, response.status, inicio);
      return handleResponse<T>(response);
    } catch (error) {
      registrarApi("DELETE", endpoint, 0, inicio);
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Erro ao conectar com servidor",
        status: 0,
      };
    }
  },
};
