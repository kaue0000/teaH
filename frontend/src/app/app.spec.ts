import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from './api.service';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the sign-in experience', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h2')?.textContent).toContain('Entre na sua conta');
  });

  it('should finish loading and show the API error when login fails', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.email = 'nao-cadastrado@example.com';
    app.password = 'senha-invalida';

    const login = app.authenticate();
    const request = TestBed.inject(HttpTestingController).expectOne(
      `${API_URL}/auth/login`,
    );
    request.flush(
      { message: 'E-mail ou senha inválidos.' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await login;

    expect(app.busy()).toBe(false);
    expect(app.error()).toBe('E-mail ou senha inválidos.');
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[role="alert"]')?.textContent,
    ).toContain('E-mail ou senha inválidos.');
  });
});
