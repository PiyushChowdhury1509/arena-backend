import { Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
} from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { TaskPriority, TaskStatus } from '../../common/enums/task.enum';

export class FilterTasksDto extends PaginationDto {
  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @IsOptional()
  @IsMongoId()
  assigneeId?: string;

  @IsOptional()
  @IsEnum(TaskStatus, { each: true })
  @Type(() => String)
  status?: TaskStatus | TaskStatus[];

  @IsOptional()
  @IsEnum(TaskPriority, { each: true })
  @Type(() => String)
  priority?: TaskPriority | TaskPriority[];

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dueBefore?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dueAfter?: Date;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'updatedAt' | 'dueDate' | 'priority' = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}
