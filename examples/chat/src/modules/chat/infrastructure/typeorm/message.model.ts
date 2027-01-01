import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('messages')
export class MessageModel {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index()
  @Column('varchar')
  room!: string;

  @Column('varchar')
  userId!: string;

  @Column('varchar')
  nickname!: string;

  @Column('varchar')
  text!: string;

  @Column('timestamptz')
  sentAt!: Date;
}
