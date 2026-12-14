import type { ErrorRequestHandler, RequestHandler } from 'express';

const CLIENT_ERROR_MESSAGES: Record<number, string> = {
  400: 'Requisição inválida',
  413: 'Corpo da requisição grande demais',
  415: 'Tipo de conteúdo não suportado',
};

// Erros do body parser (JSON malformado, corpo grande demais) trazem o status 4xx.
function getClientErrorStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return undefined;
  }

  const { status } = error;

  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
};

// O Express só reconhece um tratador de erros se a função tiver 4 parâmetros.
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const clientStatus = getClientErrorStatus(error);

  if (clientStatus) {
    res
      .status(clientStatus)
      .json({ error: CLIENT_ERROR_MESSAGES[clientStatus] ?? 'Requisição inválida' });
    return;
  }

  console.error('Erro não tratado:', error);
  res.status(500).json({ error: 'Erro interno do servidor' });
};