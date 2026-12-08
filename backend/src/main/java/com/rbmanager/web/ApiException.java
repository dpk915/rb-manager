package com.rbmanager.web;

public class ApiException extends RuntimeException {
    public final int status;

    public ApiException(int status, String message) {
        super(message);
        this.status = status;
    }

    public static ApiException bad(String msg) { return new ApiException(400, msg); }
    public static ApiException notFound(String what) { return new ApiException(404, what + " not found"); }
    public static ApiException conflict(String msg) { return new ApiException(409, msg); }
}
