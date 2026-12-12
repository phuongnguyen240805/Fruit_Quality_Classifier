describe('Authentication navigation', () => {
  it('opens the login screen before protected pages', () => {
    cy.visit('/batches');
    cy.url().should('include', '/login');
    cy.findByRole('heading', { name: 'Đăng nhập AgriScan' }).should(
      'be.visible'
    );
    cy.findByRole('textbox', { name: 'Email' }).should('be.visible');
  });
  it('rejects unauthenticated access to batch data', () => {
    cy.request({ url: '/api/batches', failOnStatusCode: false })
      .its('status')
      .should('eq', 401);
  });
});
