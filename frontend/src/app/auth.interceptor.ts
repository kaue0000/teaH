import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { SessionService } from './session.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const user = inject(SessionService).user();
  if (!user || request.headers.has('Authorization')) return next(request);

  return next(
    request.clone({
      setHeaders: { Authorization: `Bearer ${user.token}` },
    }),
  );
};
