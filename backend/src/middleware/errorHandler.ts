import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../lib/errors";

type ErrorIssue = {
  path: string;
  message: string;
};

type ErrorBody = {
  error: string;
  message: string;
  issues?: ErrorIssue[];
};

function send(res: Response, status: number, body: ErrorBody): void {
  res.status(status).json(body);
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (res.headersSent) {
    return;
  }

  if (err instanceof ZodError) {
    send(res, 400, {
      error: "BAD_REQUEST",
      message: "Validation failed",
      issues: err.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    send(res, 400, {
      error: "BAD_REQUEST",
      message: "Invalid JSON body",
    });
    return;
  }

  if (err instanceof AppError) {
    send(res, err.statusCode, {
      error: err.code,
      message: err.message,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      send(res, 409, {
        error: "CONFLICT",
        message: "A record with that value already exists",
      });
      return;
    }

    if (err.code === "P2025") {
      send(res, 404, {
        error: "NOT_FOUND",
        message: "Record not found",
      });
      return;
    }

    if (err.code === "P2003") {
      send(res, 400, {
        error: "BAD_REQUEST",
        message: "Related record does not exist",
      });
      return;
    }
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientKnownRequestError
  ) {
    console.error(err);
    send(res, 500, {
      error: "INTERNAL_SERVER_ERROR",
      message: "Database request failed",
    });
    return;
  }

  console.error(err);
  send(res, 500, {
    error: "INTERNAL_SERVER_ERROR",
    message: "Something went wrong",
  });
};
