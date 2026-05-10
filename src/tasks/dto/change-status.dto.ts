import { IsEnum } from 'class-validator';
import { TaskStatus } from '../../common/enums/task.enum';

export class ChangeStatusDto {
  @IsEnum(TaskStatus)
  status: TaskStatus;
}
