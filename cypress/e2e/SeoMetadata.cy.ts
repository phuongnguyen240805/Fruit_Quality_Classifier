describe('Protected report access', () => {
  it('does not expose the report screen before login', () => {
    cy.visit('/dashboard');
    cy.url().should('include', '/login');
    cy.findByRole('heading', { name: 'Đăng nhập AgriScan' }).should(
      'be.visible'
    );
    cy.contains('Thống kê mẫu đã xác nhận').should('not.exist');
  });
});
