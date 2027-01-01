import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddEmailConfirmed1798800000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'users',
      new TableColumn({ name: 'emailConfirmed', type: 'boolean', default: false }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'emailConfirmed');
  }
}
