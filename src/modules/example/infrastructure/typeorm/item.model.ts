import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('items')
export class ItemModel {
  @PrimaryColumn('varchar')
  id!: string;

  @Column('varchar')
  name!: string;
}
