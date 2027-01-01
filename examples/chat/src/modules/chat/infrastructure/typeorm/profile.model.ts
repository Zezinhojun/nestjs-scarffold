import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('profiles')
export class ProfileModel {
  @PrimaryColumn('varchar')
  userId!: string;

  @Column('varchar', { unique: true })
  nickname!: string;
}
