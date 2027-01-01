import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateChat1798700000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'profiles',
        columns: [
          { name: 'userId', type: 'varchar', isPrimary: true },
          { name: 'nickname', type: 'varchar', isUnique: true },
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'messages',
        columns: [
          {
            name: 'id',
            type: 'integer',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'room', type: 'varchar' },
          { name: 'userId', type: 'varchar' },
          { name: 'nickname', type: 'varchar' },
          { name: 'text', type: 'varchar' },
          { name: 'sentAt', type: 'timestamptz' },
        ],
      }),
    );
    await queryRunner.createIndex('messages', new TableIndex({ columnNames: ['room', 'id'] }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('messages');
    await queryRunner.dropTable('profiles');
  }
}
